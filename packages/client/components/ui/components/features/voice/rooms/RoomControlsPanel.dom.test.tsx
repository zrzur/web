// Owner, 2026-11-30: only a temporary room's owner controls it; the member
// search must work, say where people are, and let them into a locked room
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { createSignal } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  put: vi.fn(async () => undefined),
  delete: vi.fn(async () => undefined),
}));
const me = vi.hoisted(() => ({ id: "owner" }));
const names: Record<string, string> = {
  owner: "Maher",
  inside: "Sara",
  busy: "Omar",
  free: "Lina",
  bot: "Helper",
};

vi.mock("@revolt/client", () => ({
  useClient: () => () => ({
    user: me,
    api,
    users: {
      get: (id: string) => ({
        displayName: names[id],
        username: names[id],
        bot: id === "bot" ? {} : undefined,
      }),
    },
    serverMembers: {
      getByKey: ({ user }: { user: string }) => ({ displayName: names[user] }),
    },
  }),
}));
const showError = vi.hoisted(() => vi.fn());
vi.mock("@revolt/modal", () => ({ useModals: () => ({ showError }) }));
vi.mock("@revolt/ui/icons/Icon", () => ({
  Icon: (props: { name: string }) => <i data-icon={props.name} />,
}));

import RoomControlsPanel from "./RoomControlsPanel";

const CONNECT = 1n << 30n;
const VIEW = 1n << 20n;

let dispose: (() => void) | undefined;
const [voice, setVoice] = createSignal({ locked: false, hidden: false });
const [owner, setOwner] = createSignal("owner");

function channel(grants: string[] = ["ViewChannel", "Connect"]) {
  const elsewhere = {
    id: "games",
    name: "Games",
    isVoice: true,
    havePermission: () => true,
    voiceParticipants: new Map([["busy", {}]]),
  };
  const room = {
    id: "room",
    name: "Maher's room",
    serverId: "server",
    get temporaryForId() {
      return owner();
    },
    get voice() {
      return { maxUsers: undefined, ...voice() };
    },
    memberPermissions: {
      owner: { a: VIEW | CONNECT, d: 0n },
    },
    voiceParticipants: new Map([
      ["owner", {}],
      ["inside", {}],
    ]),
    havePermission: (...wanted: string[]) =>
      wanted.every((permission) => grants.includes(permission)),
    edit: vi.fn(async () => undefined),
    editRoom: vi.fn(async (data: { locked?: boolean }) => {
      if (data.locked !== undefined)
        setVoice((now) => ({ ...now, locked: !!data.locked }));
    }),
    addRoomGuest: vi.fn(async () => undefined),
    removeRoomGuest: vi.fn(async () => undefined),
    server: {
      channels: [] as unknown[],
      queryMembersExperimental: vi.fn(async () => ({
        members: ["inside", "busy", "free", "bot"].map((user) => ({
          id: { user },
        })),
        users: [],
      })),
    },
  };
  room.server.channels = [room, elsewhere];
  return room;
}

function show(room: ReturnType<typeof channel>, onClose = vi.fn()) {
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <RoomControlsPanel channel={room as never} onClose={onClose} />
      </I18nProvider>
    ),
    document.body.firstElementChild as HTMLElement,
  );
  return onClose;
}

const q = (selector: string) =>
  document.querySelector(selector) as HTMLElement | null;

beforeEach(() => {
  vi.useFakeTimers();
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.replaceChildren(document.createElement("div"));
  setVoice({ locked: false, hidden: false });
  setOwner("owner");
  me.id = "owner";
  api.put.mockClear();
  api.delete.mockClear();
});
afterEach(() => {
  dispose?.();
  vi.useRealTimers();
});

describe("the room's controls", () => {
  it("the lock switch follows the room's real state", async () => {
    const room = channel();
    show(room);
    const lock = q("[data-testid=room-lock]")!;
    expect(lock.getAttribute("aria-checked")).toBe("false");
    // the row keeps its icon either way: the switch says the state
    expect(lock.querySelector("[data-icon]")?.getAttribute("data-icon")).toBe(
      "lock-simple",
    );
    lock.click();
    await vi.runAllTimersAsync();
    expect(room.editRoom).toHaveBeenCalledWith({ locked: true });
    expect(lock.getAttribute("aria-checked")).toBe("true");
    expect(lock.querySelector("[data-icon]")?.getAttribute("data-icon")).toBe(
      "lock-simple",
    );
  });

  it("the owner mutes and removes people inside, through the room's routes", async () => {
    show(channel());
    q("[data-testid=room-mute-inside]")!.click();
    await vi.runAllTimersAsync();
    expect(api.put).toHaveBeenCalledWith("/channels/room/room/muted/inside");
    q("[data-testid=room-remove-inside]")!.click();
    await vi.runAllTimersAsync();
    expect(api.put).toHaveBeenCalledWith("/channels/room/room/removed/inside");
    // not themselves
    expect(q("[data-testid=room-mute-owner]")).toBeNull();
  });

  it("searches as you type and says where everyone is", async () => {
    const room = channel();
    show(room);
    const input = q("[data-testid=room-find]") as HTMLInputElement;
    input.value = "a";
    input.dispatchEvent(new InputEvent("input", { bubbles: true }));
    await vi.advanceTimersByTimeAsync(300);
    await vi.runAllTimersAsync();

    expect(room.server.queryMembersExperimental).toHaveBeenCalledWith("a");
    // no bots
    expect(q("[data-testid=room-found-bot]")).toBeNull();
    expect(q("[data-testid=room-found-inside]")?.textContent).toContain(
      "In the room",
    );
    expect(q("[data-testid=room-let-in-inside]")).toBeNull();
    // in another voice room: shown, and can still be let in
    expect(q("[data-testid=room-found-busy]")?.textContent).toContain(
      "In Games",
    );
    q("[data-testid=room-let-in-busy]")!.click();
    await vi.runAllTimersAsync();
    expect(room.addRoomGuest).toHaveBeenCalledWith("busy");
    expect(q("[data-testid=room-let-in-free]")).not.toBeNull();
  });

  it("closes as soon as the room is handed over", async () => {
    const onClose = show(channel());
    setOwner("inside");
    await vi.runAllTimersAsync();
    expect(onClose).toHaveBeenCalled();
  });

  it("a moderator sees it as moderating someone else's room", () => {
    me.id = "mod";
    show(channel(["ViewChannel", "Connect", "ManagePermissions"]));
    expect(q("[data-room-controls]")?.getAttribute("aria-label")).toBe(
      "Moderate room",
    );
    expect(q("[data-testid=room-moderating]")?.textContent).toContain("Maher");
  });
});
