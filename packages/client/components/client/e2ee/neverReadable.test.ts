import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type Channel, Client } from "@zrzur/sdk/solid";

import {
  editScheduled,
  refreshScheduled,
  resetScheduled,
  scheduleMessage,
} from "../../app/interface/scheduled/scheduledStore";
import { E2ee } from "./E2ee";
import { e2eeOf, signOutE2ee } from "./index";
import {
  KnownEncrypted,
  encryptedChats,
  forgetKnownOf,
  knowsEncrypted,
} from "./registry";

// Once a chat is known here to be encrypted, nothing readable leaves for it:
// whatever the server answers, whoever wrote it.

const bytes = new Uint8Array([1]);
/** The Worker's answers of a device that is in no group */
const worker: Record<string, unknown> = {
  wordsValid: true,
  lockDevice: bytes,
  keyPackages: [bytes],
  lastResortKeyPackage: bytes,
  wrapPasskey: bytes,
  hasGroup: false,
};
vi.mock("./keyWorker", () => ({
  KeyWorker: class {
    call = async (op: string) => worker[op] ?? true;
    end() {}
  },
}));

const API = "https://api.example.test";
const DM = "01DMENCRYPTED0000000000000";
const PLAIN = "01DMPLAIN00000000000000000";
const GROUP = "01GROUP0000000000000000000";
const SECRET = "the secret words";

type Sent = { method: string; path: string; body: string };
let sent: Sent[];
/** What the server answers, by "METHOD /path" */
let answers: Record<string, () => { status: number; body: unknown }>;

function storage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
    key: (at: number) => [...items.keys()][at] ?? null,
    get length() {
      return items.size;
    },
  };
}

function make(user = "me", baseURL = API) {
  const client = new Client({ baseURL, eagerFetching: false });
  client.user = { id: user } as never;
  const e2ee = new E2ee(client);
  for (const [id, type] of [
    [DM, "DirectMessage"],
    [PLAIN, "DirectMessage"],
    [GROUP, "Group"],
  ])
    client.channels.getOrCreate(id, {
      _id: id,
      channel_type: type,
      recipients: ["me", "omar"],
      ...(type === "Group" ? { name: "g", owner: "me" } : { active: true }),
    } as never);
  return { client, e2ee, dm: client.channels.get(DM)! as Channel };
}

const leaks = () => sent.filter((request) => request.body.includes(SECRET));

/** The chat is known the way it is in the app: an encrypted message came */
function seeEncrypted(e2ee: E2ee, channelId = DM) {
  e2ee.decode({ channelId } as never);
}

function message(client: Client, channel: string, extra: object = {}) {
  return client.messages.getOrCreate("01MESSAGE", {
    _id: "01MESSAGE",
    channel,
    author: "me",
    content: "old",
    ...extra,
  } as never);
}

beforeEach(() => {
  sent = [];
  answers = {};
  encryptedChats.clear();
  vi.stubGlobal("localStorage", storage());
  vi.stubGlobal("sessionStorage", storage());
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname;
    const method = init.method ?? "GET";
    sent.push({ method, path, body: String(init.body ?? "") });
    const answer = answers[`${method} ${path}`]?.() ?? {
      status: 200,
      body: { _id: "01SENT", channel: path.split("/")[2], author: "me" },
    };
    return new Response(JSON.stringify(answer.body), {
      status: answer.status,
    });
  });
});
afterEach(() => {
  resetScheduled();
  vi.unstubAllGlobals();
});

describe("a chat known to be encrypted", () => {
  it("takes no readable text while the server says encryption is off", async () => {
    const { e2ee, dm } = make();
    seeEncrypted(e2ee);
    // no configuration at all: `features.e2ee` is not there
    await e2ee.refresh();
    expect(e2ee.status()).toBe("unavailable");
    await expect(dm.sendMessage(SECRET)).rejects.toMatchObject({
      type: "E2eeRequired",
    });
    expect(leaks()).toEqual([]);
  });

  it("takes none when a lookup fails, also after a reload", async () => {
    seeEncrypted(make().e2ee);
    encryptedChats.clear();
    // the page again: only what the browser kept
    const { e2ee, dm } = make();
    answers[`GET /channels/${DM}/e2ee/group_info`] = () => ({
      status: 500,
      body: {},
    });
    expect(e2ee.status()).toBe("loading");
    await expect(dm.sendMessage(SECRET)).rejects.toMatchObject({
      type: "E2eeRequired",
    });
    expect(leaks()).toEqual([]);
    expect(encryptedChats.has(DM)).toBe(true);
  });

  it("takes none unlocked, when the server says it has no group", async () => {
    const { client, e2ee, dm } = make();
    vi.stubGlobal("window", {
      addEventListener() {},
      removeEventListener() {},
    });
    const say = (body: unknown) => () => ({ status: 200, body });
    answers = {
      "GET /e2ee/bundle": say({ wraps: [{ kind: "recovery", data: "AQ==" }] }),
      "GET /e2ee/devices/@me/state": say({ version: 0 }),
      "PUT /e2ee/devices/@me/state": say({ version: 1 }),
      "POST /e2ee/devices/@me/key_packages": say({
        count: 20,
        last_resort: true,
      }),
      "GET /e2ee/welcomes": say([]),
      [`GET /channels/${DM}/e2ee/group_info`]: say({ epoch: 0 }),
      [`GET /channels/${PLAIN}/e2ee/group_info`]: say({ epoch: 0 }),
      "POST /e2ee/key_packages/claim": say({ devices: [] }),
    };
    expect(await e2ee.unlockWithWords("twelve words")).toBe(true);
    seeEncrypted(e2ee);
    await expect(dm.sendMessage(SECRET)).rejects.toMatchObject({
      type: "E2eeRequired",
    });
    expect(leaks()).toEqual([]);
    // a chat that never was encrypted goes on as before
    await client.channels.get(PLAIN)!.sendMessage(SECRET);
    expect(leaks()).toHaveLength(1);
    e2ee.dispose();
  });

  it("holds back what was let through before the chat was known (a race)", async () => {
    const { client, e2ee, dm } = make();
    // the codec answers "send as it is", and the chat is encrypted meanwhile
    client.messageCodec = {
      ...client.messageCodec!,
      encode: async (_channel, data) => {
        seeEncrypted(e2ee);
        return { data };
      },
    };
    await expect(dm.sendMessage(SECRET)).rejects.toMatchObject({
      type: "E2eeRequired",
    });
    expect(leaks()).toEqual([]);
  });

  it("takes no poll, sticker, invite, forward or scheduled message", async () => {
    const { client, e2ee, dm } = make();
    seeEncrypted(e2ee);
    client.messageCodec = undefined;
    const from = message(client, PLAIN);
    for (const attempt of [
      () => dm.sendMessage({ poll: { question: SECRET } } as never),
      () => dm.sendMessage({ sticker: SECRET } as never),
      () => dm.sendMessage({ game_invite: { game: SECRET } } as never),
      () => from.forward(dm, SECRET),
      () =>
        scheduleMessage(client, {
          channel: DM,
          content: SECRET,
          send_at: 1,
          silent: false,
        }),
      // beside a ciphertext they are just as readable
      () =>
        dm.sendMessage({
          e2ee: { epoch: 1, device: "d", data: "AA==" },
          poll: { question: SECRET },
        } as never),
    ])
      await expect(attempt()).rejects.toMatchObject({ type: "E2eeTextOnly" });
    expect(sent).toEqual([]);
  });

  it("takes no readable edit, of a message or of a scheduled one", async () => {
    const { client, e2ee } = make();
    seeEncrypted(e2ee);
    await expect(
      message(client, DM).edit({ content: SECRET }),
    ).rejects.toMatchObject({ type: "CannotEditMessage" });

    answers["GET /users/@me/scheduled_messages"] = () => ({
      status: 200,
      body: { scheduled: [{ _id: "s1", channel: DM, content: "x" }] },
    });
    await refreshScheduled(client);
    await expect(
      editScheduled(client, "s1", { content: SECRET }),
    ).rejects.toMatchObject({ type: "E2eeTextOnly" });
    expect(leaks()).toEqual([]);
  });

  it("still takes ciphertext, and other chats take text", async () => {
    const { client, e2ee, dm } = make();
    seeEncrypted(e2ee);
    client.messageCodec = undefined;
    await dm.sendMessage({
      e2ee: { epoch: 1, device: "d", data: "AA==" },
    } as never);
    await client.channels.get(PLAIN)!.sendMessage(SECRET);
    expect(sent.map((request) => request.path)).toEqual([
      `/channels/${DM}/messages`,
      `/channels/${PLAIN}/messages`,
    ]);
  });
});

describe("the list of known chats", () => {
  it("belongs to one server and one account", () => {
    seeEncrypted(make().e2ee);
    expect(make().e2ee.knowsEncrypted(DM)).toBe(true);
    expect(make("omar").e2ee.knowsEncrypted(DM)).toBe(false);
    expect(make("me", "https://b.test").e2ee.knowsEncrypted(DM)).toBe(false);
  });

  it("keeps what another tab learned, and goes at sign-out", () => {
    const one = make();
    const two = make();
    // both loaded before either learned anything
    one.e2ee.knowsEncrypted(DM);
    two.e2ee.knowsEncrypted(DM);
    seeEncrypted(one.e2ee, DM);
    seeEncrypted(two.e2ee, GROUP);
    const { client, e2ee } = make();
    expect(knowsEncrypted(client, DM)).toBe(true);
    expect(knowsEncrypted(client, GROUP)).toBe(true);
    e2ee.dispose();
    expect(make().e2ee.knowsEncrypted(DM)).toBe(false);
    // what the old client was about to send is still held back
    expect(e2ee.knowsEncrypted(DM)).toBe(true);
    e2ee.decode({ channelId: GROUP } as never);
    expect(make().e2ee.knowsEncrypted(GROUP)).toBe(false);
  });

  it("goes for an account signed out while another is open", () => {
    seeEncrypted(make("omar").e2ee);
    seeEncrypted(make("me").e2ee);
    forgetKnownOf("omar");
    expect(make("omar").e2ee.knowsEncrypted(DM)).toBe(false);
    expect(make("me").e2ee.knowsEncrypted(DM)).toBe(true);
  });

  it("ends with the account's sign-out", () => {
    const client = new Client({ baseURL: API, eagerFetching: false });
    client.user = { id: "me" } as never;
    const e2ee = e2eeOf(client);
    seeEncrypted(e2ee);
    signOutE2ee(client);
    expect(e2ee.status()).toBe("unavailable");
    expect(make().e2ee.knowsEncrypted(DM)).toBe(false);
  });

  it("works in memory where storage is blocked", () => {
    vi.stubGlobal("localStorage", undefined);
    const known = new KnownEncrypted({}, () => "server|me");
    known.mark(DM);
    expect(known.has(DM)).toBe(true);
  });
});
