import { beforeEach, describe, expect, it } from "vitest";

import {
  type Box,
  type Do,
  type Seat,
  ASK_AGAIN,
  Bridge,
  pageLink,
  PRESS,
  PROFILES,
  scopesOf,
} from "./bridge";
import { type Json, noFacts, playingAnswer, playingOf } from "./known";
import { FLOOD, Gate, MAX_MESSAGE } from "./pace";
import said from "./protocol-1-said.json";
import table from "./protocol-1.json";
import { type ActivityPermission, PERMISSIONS } from "./types";

const HELLO = '[0,{"v":1,"encoding":"json","client_id":"draw","frame_id":"f"}]';
const LINA = { id: "1", name: "Lina" };
const OMAR = { id: "2", name: "Omar" };

let time = 1_000_000;
beforeEach(() => (time = 1_000_000));

type Said = [number, { cmd: string; evt: string | null; data: any }]; // eslint-disable-line @typescript-eslint/no-explicit-any

const say = (cmd: string, args: unknown = {}, evt?: string) =>
  JSON.stringify([1, { cmd, args, evt, nonce: "n" }]);

const sent = (d: Do | undefined) => {
  if (d?.do !== "send") throw new Error(`not an answer: ${JSON.stringify(d)}`);
  return d.value as unknown as Said;
};
const data = (d: Do | undefined) => {
  const v = sent(d);
  expect(v[1].evt).toBeNull();
  return v[1].data;
};
const code = (d: Do | undefined) => {
  const v = sent(d);
  expect(v[1].evt).toBe("ERROR");
  return v[1].data.code;
};

function bridge(seat?: Partial<Seat>, app = "draw") {
  const b = new Bridge(
    app,
    LINA,
    seat && {
      launchToken: "T",
      allowed: [],
      place: { channel: "ROOM", server: "SERVER", name: "Games", kind: 2 },
      ...seat,
    },
    "en",
    () => time,
    () => 1_800_000_000_000,
  );
  b.front = true;
  b.pressed = time;
  return b;
}

/** In it with somebody, everything known */
function played(allowed: readonly ActivityPermission[]) {
  const b = bridge({
    allowed: [...allowed],
    referrer: "sealed",
    launch: { custom_id: "x" },
  });
  b.setPeople([LINA, OMAR]);
  b.setFacts({
    nick: "Lin",
    colour: "#ff8800",
    account: { username: "lina", name: null, avatar: null },
    rights: 1n << 21n,
    serverName: "Friends",
    topic: "Fridays",
    voice: new Map([
      ["1", { muted: false, deaf: false }],
      ["2", { muted: true, deaf: false }],
    ]),
    faces: new Set(["2"]),
  });
  return b;
}

describe("the first word", () => {
  it("greets a page of Discord's library as the desktop app does", () => {
    const b = played(PERMISSIONS);
    expect(sent(b.hear(HELLO))).toEqual(said.ready);
  });

  it("refuses another version, encoding or app, and answers nothing before", () => {
    for (const [hello, why] of [
      ['[0,{"v":2,"encoding":"json","client_id":"draw"}]', 4004],
      ['[0,{"v":1,"encoding":"etf","client_id":"draw"}]', 4005],
      ['[0,{"v":1,"encoding":"json","client_id":"other"}]', 4000],
    ] as const) {
      const b = played([]);
      const v = sent(b.hear(hello)) as unknown as [number, { code: number }];
      expect([v[0], v[1].code]).toEqual([2, why]);
      expect(b.hear(say("GET_CURRENT_USER"))).toBeUndefined();
    }
  });

  it("tells our own game no token and no permissions", () => {
    const v = sent(bridge().hear(HELLO));
    expect(Object.keys(v[1].data.zrzur).sort()).toEqual([
      "language",
      "participants",
    ]);
  });

  it("gives a page that starts again a fresh token, one at a time", () => {
    const b = played([]);
    b.hear(HELLO);
    expect(b.hear(HELLO)).toEqual({ do: "token", nonce: null, wait: 0 });
    expect(b.hear(HELLO)).toBeUndefined();
    const [again] = b.tokenAnswer(null, "U") as unknown as Said[];
    expect(again[1].data.zrzur.launch_token).toBe("U");
    time += 1000;
    expect(b.hear(HELLO)).toEqual({ do: "token", nonce: null, wait: 4000 });
    expect(b.tokenAnswer(null, null)).toEqual([
      [2, { code: 1000, message: "The session is over" }],
    ]);
  });
});

describe("rubbish", () => {
  it("is not answered", () => {
    const b = bridge();
    b.hear(HELLO);
    for (const r of [
      "",
      "null",
      "[]",
      "[1]",
      "[1,2]",
      "[1,[]]",
      "[1,{}]",
      '{"a":1}',
      "[9,{}]",
      '[1,{"cmd":5,"nonce":"n"}]',
      "[-1,{}]",
      '["1",{"cmd":"GET_USER","nonce":"n"}]',
      `[1,{"cmd":"GET_USER","nonce":"${"n".repeat(65)}"}]`,
      "[".repeat(60_000),
    ])
      expect(b.hear(r), r.slice(0, 40)).toBeUndefined();
  });

  it("is refused where it is a command Zrzur doesn't have", () => {
    const b = played(PERMISSIONS);
    b.hear(HELLO);
    for (const c of [
      "GET_ROLES",
      "GET_GUILDS",
      "GET_QUEST",
      "SEND_MESSAGE",
      "START_STREAM",
      "ZRZUR_X",
      "constructor",
      "__proto__",
    ])
      expect(code(b.hear(say(c))), c).toBe(4002);
    expect(code(b.hear(say("SUBSCRIBE", {}, "MESSAGE_CREATE")))).toBe(4004);
    expect(code(b.hear(say("SUBSCRIBE", {})))).toBe(4004);
  });

  it("a flood ends the page, and nothing is heard after it", () => {
    const g = new Gate(() => time);
    const heard = Array.from({ length: 3000 }, () => g.pass(6));
    expect(heard.filter((v) => v === "taken")).toHaveLength(150);
    expect(heard.filter((v) => v === "flood")).toHaveLength(1);
    expect(heard.indexOf("flood")).toBe(150 + FLOOD);
    expect(g.pass(6)).toBe("shut");
    // huge ones are never read, and a few are enough
    const huge = new Gate(() => time);
    expect(
      Array.from({ length: 8 }, () => huge.pass(20 << 20)).includes("flood"),
    ).toBe(true);
    // one letter too many is left out, the next is heard
    const long = new Gate(() => time);
    expect([long.pass(MAX_MESSAGE + 1), long.pass(MAX_MESSAGE)]).toEqual([
      "left",
      "taken",
    ]);
    // a page that waits is heard again: fifty a second
    const calm = new Gate(() => time);
    for (let i = 0; i < 150; i++) calm.pass(6);
    expect(calm.pass(6)).toBe("left");
    time += 1000;
    expect(
      Array.from({ length: 60 }, () => calm.pass(6)).filter(
        (v) => v === "taken",
      ),
    ).toHaveLength(50);
  });
});

describe("addresses and scopes", () => {
  it("opens only a whole address of the web, nothing hidden in it", () => {
    expect(pageLink("https://a.example/x?y#z")).toBe("https://a.example/x?y#z");
    for (const l of [
      "javascript:alert(1)",
      "file:///c:/",
      "data:text/html,x",
      "zrzur://invite",
      "//a.example",
      "https://",
      "https://zrzur.com@evil.example",
      "https://a\\b",
      "https://a%2eb",
      "HTTPS://x",
      "https://ä.example",
      "https://a.example/ x",
      `https://a.example/${"x".repeat(2048)}`,
      5,
      null,
    ])
      expect(pageLink(l), String(l)).toBeUndefined();
  });

  it("knows the scopes of the table, and refuses every other", () => {
    for (const [asked, given] of Object.entries(table.scopes))
      expect(scopesOf([asked])).toEqual([given]);
    for (const s of table.scopesWithoutEffect)
      expect(scopesOf([s])).toEqual(["identify"]);
    expect(scopesOf("identify guilds")).toEqual(["identify", "servers.read"]);
    for (const s of ["email", "bot", "messages.read", "guilds.join"])
      expect(scopesOf([s]), s).toBeUndefined();
    expect(scopesOf([5])).toBeUndefined();
    expect(scopesOf(Array(33).fill("identify"))).toBeUndefined();
  });
});

describe("what needs a yes", () => {
  it("tells nothing of the place, the voices and the friends without it", () => {
    const b = played([]);
    b.hear(HELLO);
    for (const [cmd, rule] of Object.entries(
      table.commands as Record<string, { needs?: string }>,
    ))
      if (rule.needs)
        expect(code(b.hear(say(cmd, { channel_id: "ROOM" }))), cmd).toBe(4006);
    for (const [evt, rule] of Object.entries(
      table.events as Record<string, { needs?: string }>,
    ))
      if (rule.needs)
        expect(code(b.hear(say("SUBSCRIBE", {}, evt))), evt).toBe(4006);
    expect(b.setSpeaking(new Set(["2"]))).toEqual([]);
  });

  it("and with it only of this room and this server", () => {
    const b = played(PERMISSIONS);
    b.hear(HELLO);
    for (const c of [
      "GET_CHANNELS",
      "GET_GUILD",
      "GET_CURRENT_USER_GUILD_MEMBER",
      "GET_GUILD_MEMBER",
    ])
      expect(code(b.hear(say(c, { guild_id: "ELSEWHERE" }))), c).toBe(4003);
    expect(code(b.hear(say("GET_CHANNEL", { channel_id: "OTHER" })))).toBe(
      4005,
    );
    expect(
      code(
        b.hear(say("SUBSCRIBE", { channel_id: "OTHER" }, "VOICE_STATE_UPDATE")),
      ),
    ).toBe(4005);
    expect(data(b.hear(say("GET_USER", { id: "3" })))).toBeNull();
    expect(code(b.hear(say("OPEN_USER_PROFILE", { user_id: "3" })))).toBe(4010);
  });

  it("a private chat has a number of its own, no server and no name", () => {
    const b = bridge({
      allowed: [...PERMISSIONS],
      place: { channel: "42", server: "", name: "", kind: 1 },
    });
    b.setFacts(noFacts());
    b.hear(HELLO);
    expect(data(b.hear(say("GET_CONTEXT"))).surface).toEqual({
      type: 1,
      channel_id: "42",
      guild_id: null,
    });
    expect(code(b.hear(say("GET_GUILD")))).toBe(4003);
  });

  it("our own game may ask for no box, no place and no sign-in", () => {
    const b = bridge();
    b.hear(HELLO);
    for (const c of [
      "AUTHORIZE",
      "AUTHENTICATE",
      "OPEN_EXTERNAL_LINK",
      "OPEN_INVITE_DIALOG",
      "ZRZUR_LAUNCH_TOKEN",
      "GET_CHANNEL",
      "SHARE_LINK",
      "START_PURCHASE",
      "SET_ACTIVITY",
    ])
      expect(code(b.hear(say(c))), c).toBe(4002);
    expect(code(b.hear(say("SUBSCRIBE", {}, "SPEAKING_START")))).toBe(4004);
  });

  it("the permissions it may ask for are these four", () => {
    const b = played(["voice.read"]);
    b.hear(HELLO);
    for (const permissions of [
      ["messages.read"],
      [...PERMISSIONS, "voice.read"],
      "voice.read",
      undefined,
    ])
      expect(code(b.hear(say("ZRZUR_ASK_PERMISSIONS", { permissions })))).toBe(
        4000,
      );
    // allowed already: no box
    expect(
      data(
        b.hear(say("ZRZUR_ASK_PERMISSIONS", { permissions: ["voice.read"] })),
      ),
    ).toEqual({ permissions: ["voice.read"] });
    expect(
      b.hear(
        say("ZRZUR_ASK_PERMISSIONS", {
          permissions: ["voice.read", "place.read"],
        }),
      ),
    ).toEqual({ do: "ask", nonce: "n", permissions: ["place.read"] });
    b.hear(say("SUBSCRIBE", {}, "ZRZUR_PERMISSIONS_UPDATE"));
    expect(b.askAnswer("n", ["voice.read", "place.read"])).toHaveLength(2);
    expect(b.may("place.read")).toBe(true);
    expect(b.askAnswer("n", null)).toHaveLength(1);
  });
});

describe("boxes", () => {
  const asks: [Box, string][] = [
    ["link", say("OPEN_EXTERNAL_LINK", { url: "https://a.example" })],
    [
      "permissions",
      say("ZRZUR_ASK_PERMISSIONS", { permissions: ["voice.read"] }),
    ],
    ["invite", say("OPEN_INVITE_DIALOG")],
    ["picture", say("INITIATE_IMAGE_UPLOAD")],
    ["share", say("SHARE_LINK", { message: "Come" })],
  ];
  const shown = (d: Do | undefined) => d !== undefined && d.do !== "send";

  it("come one at a time, only in front, and a no counts", () => {
    for (const [what, m] of asks) {
      const b = bridge({});
      b.hear(HELLO);
      b.front = false;
      expect(code(b.hear(m)), what).toBe(4000);
      b.front = true;
      expect(shown(b.hear(m)), what).toBe(true);
      for (const [, other] of asks) expect(code(b.hear(other))).toBe(4000);
      // however long it stays open, and a page that starts again
      time += ASK_AGAIN * 9;
      b.pressed = time;
      b.hear(HELLO);
      b.tokenAnswer(null, "U");
      expect(code(b.hear(m)), `${what} is still open`).toBe(4000);
      b.closed(what, true);
      time += ASK_AGAIN - 1;
      b.pressed = time;
      expect(code(b.hear(m)), "not at once").toBe(4000);
      time += 1;
      expect(shown(b.hear(m))).toBe(true);
      b.closed(what, true);
      time += ASK_AGAIN;
      b.pressed = time;
      expect(code(b.hear(m)), "refused twice").toBe(4000);
      const other = asks.find(([o]) => o !== what)!;
      expect(shown(b.hear(other[1])), "another kind still may").toBe(true);
    }
  });

  it("follow from a press of their own", () => {
    const b = bridge({});
    b.hear(HELLO);
    const link = asks[0][1];
    b.pressed = undefined;
    expect(code(b.hear(link))).toBe(4000);
    b.pressed = time - PRESS;
    expect(code(b.hear(link))).toBe(4000);
    b.pressed = time;
    expect(shown(b.hear(link))).toBe(true);
    // the press that brought one box brings no second one
    b.closed("link", false);
    time += ASK_AGAIN;
    expect(code(b.hear(link))).toBe(4000);
    b.pressed = time;
    expect(shown(b.hear(link))).toBe(true);
  });

  it("the first sign-in follows from Start, the next from a press", () => {
    const b = bridge({});
    b.pressed = undefined;
    expect(b.ask("sign_in")).toBeUndefined();
    b.closed("sign_in", false);
    time += ASK_AGAIN;
    expect(b.ask("sign_in")).toBeTruthy();
  });

  it("profiles come to an end", () => {
    const b = bridge({});
    for (let i = 0; i < PROFILES; i++) {
      expect(b.ask("profile")).toBeUndefined();
      b.closed("profile", true);
      time += ASK_AGAIN;
      b.pressed = time;
    }
    expect(b.ask("profile")).toBeTruthy();
    expect(b.ask("share")).toBeUndefined();
  });
});

describe("signing in", () => {
  it("is for this app, with PKCE as S256 or none, one at a time", () => {
    const b = bridge({});
    b.hear(HELLO);
    expect(code(b.hear(say("AUTHORIZE", { client_id: "other" })))).toBe(4007);
    expect(code(b.hear(say("AUTHORIZE", { scope: ["email"] })))).toBe(4002);
    expect(code(b.hear(say("AUTHORIZE", { code_challenge: "x" })))).toBe(4000);
    const challenge = "a".repeat(43);
    expect(
      code(
        b.hear(
          say("AUTHORIZE", {
            code_challenge: challenge,
            code_challenge_method: "plain",
          }),
        ),
      ),
    ).toBe(4000);
    expect(
      b.hear(
        say("AUTHORIZE", {
          client_id: "draw",
          scope: ["identify", "guilds"],
          code_challenge: challenge,
          code_challenge_method: "S256",
        }),
      ),
    ).toEqual({
      do: "sign_in",
      nonce: "n",
      scopes: ["identify", "servers.read"],
      challenge,
    });
    expect(code(b.hear(say("AUTHORIZE")))).toBe(4000);
    expect(
      b.signInAnswer("n", { error: "The person did not sign in" }),
    ).toEqual([
      1,
      {
        cmd: "AUTHORIZE",
        evt: "ERROR",
        data: { code: 4000, message: "The person did not sign in" },
        nonce: "n",
      },
    ]);
  });

  it("a token that is none is not even looked at", () => {
    const b = bridge({});
    b.hear(HELLO);
    for (const access_token of ["", "a b", "x".repeat(513), 5, "ä"])
      expect(code(b.hear(say("AUTHENTICATE", { access_token })))).toBe(4009);
    expect(b.hear(say("AUTHENTICATE", { access_token: "zat_1" }))).toEqual({
      do: "check",
      nonce: "n",
      token: "zat_1",
    });
    const no = b.tokenChecked("n", null) as unknown as Said;
    expect(no[1].data.code).toBe(4009);
  });
});

describe("the table both apps keep", () => {
  it("every command answers as it says", () => {
    for (const [cmd, rule] of Object.entries(
      table.commands as Record<
        string,
        { needs?: string; box?: string; refused?: number }
      >,
    )) {
      const b = played(PERMISSIONS);
      b.hear(HELLO);
      const d = b.hear(say(cmd, {}, "ZRZUR_LANGUAGE_UPDATE"));
      if (rule.refused) expect(code(d), cmd).toBe(rule.refused);
      else
        expect(d?.do !== "send" || sent(d)[1].data?.code !== 4002, cmd).toBe(
          true,
        );
    }
    for (const evt of Object.keys(table.events)) {
      const b = played(PERMISSIONS);
      b.hear(HELLO);
      const v = sent(b.hear(say("SUBSCRIBE", {}, evt)));
      expect(v[1].data.code, evt).not.toBe(4004);
    }
  });

  it("says to the letter what the desktop app says", () => {
    const b = played(PERMISSIONS);
    b.hear(HELLO);
    const events: Json[] = [];
    for (const e of [
      "VOICE_STATE_UPDATE",
      "SPEAKING_START",
      "SPEAKING_STOP",
      "ACTIVITY_LAYOUT_MODE_UPDATE",
      "ORIENTATION_UPDATE",
      "THERMAL_STATE_UPDATE",
      "CURRENT_GUILD_MEMBER_UPDATE",
      "RELATIONSHIP_UPDATE",
      "ACTIVITY_INSTANCE_PARTICIPANTS_UPDATE",
      "ENTITLEMENT_CREATE",
    ]) {
      data(
        b.hear(say("SUBSCRIBE", { channel_id: "ROOM", guild_id: "SERVER" }, e)),
      );
      events.push(...b.firstNews());
    }
    b.hear(say("AUTHENTICATE", { access_token: "zat_1" }));
    const answers: Json[] = [
      b.tokenChecked("n", {
        token: "zat_1",
        user: { _id: "01L", username: "lina", discriminator: "0001" },
        scopes: ["identify"],
        until: Date.parse("2026-12-25T12:00:00.000Z"),
        name: "Sketch",
      })!,
    ];
    data(b.hear(say("SUBSCRIBE", {}, "CURRENT_USER_UPDATE")));
    events.push(...b.firstNews());
    events.push(...b.setSpeaking(new Set(["2"])));
    events.push(...b.setSpeaking(new Set()));
    events.push(...b.setSmall(true));
    for (const [cmd, args] of [
      ["GET_ACTIVITY_INSTANCE_CONNECTED_PARTICIPANTS", {}],
      ["GET_PLATFORM_BEHAVIORS", {}],
      ["USER_SETTINGS_GET_LOCALE", {}],
      ["ENCOURAGE_HW_ACCELERATION", {}],
      ["SET_ORIENTATION_LOCK_STATE", { lock_state: 1 }],
      ["SET_CONFIG", { use_interactive_pip: true }],
      ["CAPTURE_LOG", { level: "log", message: "x" }],
      ["GET_CHANNEL", { channel_id: "ROOM" }],
      ["GET_CHANNELS", { guild_id: "SERVER" }],
      ["GET_CHANNEL_PERMISSIONS", {}],
      ["GET_GUILD", { guild_id: "SERVER" }],
      ["GET_CURRENT_USER", {}],
      ["GET_CURRENT_USER_GUILD_MEMBER", { guild_id: "SERVER" }],
      ["GET_GUILD_MEMBER", { guild_id: "SERVER", user_id: "2" }],
      ["GET_USER", { id: "2" }],
      ["GET_CONTEXT", {}],
      ["GET_SKUS_EMBEDDED", {}],
      ["GET_ENTITLEMENTS_EMBEDDED", {}],
      ["GET_QUEST_ENROLLMENT_STATUS", { quest_id: "7" }],
      ["QUEST_START_TIMER", { quest_id: "7" }],
      ["REQUEST_PROXY_TICKET_REFRESH", {}],
    ] as const)
      answers.push(sent(b.hear(say(cmd, args))) as unknown as Json);
    const playing = playingOf(
      { details: "Level 3", party: { size: [1, 4] } },
      1,
    )!;
    answers.push(
      b.answer("SET_ACTIVITY", "n", {
        ok: playingAnswer(playing, "draw", "Sketch"),
      })!,
      b.friendsTold("n", [OMAR, { id: "3", name: "Sami" }])!,
      b.linkAnswer("n", true)!,
    );

    // what the desktop app says for the same, word for word
    const of = (list: unknown[], cmd: string) =>
      (list as Said[]).filter((v) => v[1].cmd === cmd).map((v) => v[1]);
    for (const v of answers as unknown as Said[]) {
      const desktop = structuredClone(of(said.answers, v[1].cmd)[0]);
      expect(desktop, v[1].cmd).toBeDefined();
      // the one difference: which app it runs in
      if (v[1].cmd === "GET_CONTEXT") desktop.data.platform = "web";
      expect(v[1], v[1].cmd).toEqual(desktop);
    }
    const kinds = (list: unknown[]) =>
      new Set((list as Said[]).map((v) => v[1].evt));
    expect(kinds(events)).toEqual(kinds(said.events));
  });
});
