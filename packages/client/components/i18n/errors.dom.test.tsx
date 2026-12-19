import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { ApiError } from "@zrzur/sdk";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  errorDetails,
  errorTitle,
  translatedError,
  useError,
  useLinkedServiceError,
} from "./errors";

let dispose: (() => void) | undefined;
let translate: ReturnType<typeof useError>;
let linkedServiceError: ReturnType<typeof useLinkedServiceError>;

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.innerHTML = '<div id="root"></div>';
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        {(() => {
          translate = useError();
          linkedServiceError = useLinkedServiceError();
          return null;
        })()}
      </I18nProvider>
    ),
    document.getElementById("root")!,
  );
});
afterEach(() => dispose?.());

describe("validation errors", () => {
  const RAW =
    'statement: Validation error: length [{"min": 20, "max": 1000, "value": "hi"}]';

  it("the verification form says what the field needs", () => {
    const error = new ApiError(400, "POST", "/bots/1/verification", {
      type: "FailedValidation",
      error: "statement must be between 20 and 1000 characters",
      fields: [{ field: "statement", rule: "length", min: 20, max: 1000 }],
    });
    expect(translate(error)).toBe(
      "Description: Between 20 and 1000 characters.",
    );
  });

  it("names the link that is wrong", () => {
    const error = new ApiError(400, "POST", "/bots/1/verification", {
      type: "FailedValidation",
      fields: [{ field: "privacy_policy_url", rule: "https" }],
    });
    expect(translate(error)).toBe(
      "Privacy policy link: Use a link that starts with https://",
    );
  });

  it("shows no raw validator text from an older server, nowhere", () => {
    const error = new ApiError(400, "POST", "/bots/1/verification", {
      type: "FailedValidation",
      error: RAW,
      location: "crates/delta/src/routes/bots/verification.rs:143:9",
    });
    const shown = `${translate(error)}\n${errorDetails(error)}`;
    for (const raw of ["Validation error", "length [", "crates/", "/bots/1"])
      expect(shown).not.toContain(raw);
    expect(translate(error)).toBe(
      "Something you entered isn't valid. Check it and try again.",
    );
    expect(errorDetails(RAW)).toBeUndefined();
  });

  it("keeps paths with tokens out of Details", () => {
    const error = new ApiError(500, "POST", "/webhooks/1/secret-token", {
      type: "InternalError",
      location: "crates/core/src/lib.rs:1:1",
    });
    expect(errorDetails(error)).toBe("InternalError");
  });

  it("says who can hold the creator rank", () => {
    const error = {
      type: "FailedValidation",
      fields: [{ field: "user", rule: "adult" }],
    };
    expect(translate(error)).toContain(
      "Only people who declared they are 18 or over can be creators.",
    );
  });

  it("a rule it does not know falls back to plain words", () => {
    const error = {
      type: "FailedValidation",
      fields: [{ field: "x", rule: "new" }],
    };
    expect(translate(error)).toBe(
      "Something you entered isn't valid. Check it and try again.",
    );
  });
});

describe("the weekly bot limit", () => {
  it("says the limit and the day it resets", () => {
    const resets_at = Date.UTC(2026, 10, 13, 12);
    const message = translate({
      type: "TooManyBotCreations",
      max: 7,
      resets_at,
    });
    expect(message).toContain("limit of 7 new bots a week");
    expect(message).toContain("2026");
  });

  it("still explains the reset without a date", () => {
    expect(translate({ type: "TooManyBotCreations", max: 7 })).toContain(
      "Each one counts for 7 days",
    );
  });
});

describe("useError rate limits", () => {
  it("a plain 429 from the SDK says when to try again", () => {
    // the SDK's ApiError: `type` is "Unknown" when the body had none
    const error = new ApiError(429, "POST", "/x", { retry_after: 7000 }, 7000);
    expect(error.type).toBe("Unknown");
    expect(translate(error)).toMatch(/Try again in 7 seconds/);
  });

  it("says second for one", () => {
    const error = new ApiError(429, "POST", "/x", { retry_after: 400 }, 400);
    expect(translate(error)).toMatch(/Try again in 1 second\./);
  });

  it("a raw body without a type still works", () => {
    expect(translate({ retry_after: 3000 })).toMatch(/in 3 seconds/);
  });

  it("a typed 429 keeps its own words", () => {
    const error = new ApiError(429, "POST", "/x", {
      type: "InSlowmode",
      retry_after: 3000,
    });
    expect(translate(error)).not.toMatch(/Try again in 3 seconds/);
  });

  it("too many sign-in attempts say how many minutes to wait", () => {
    const error = new ApiError(
      429,
      "POST",
      "/auth/session/login",
      { type: "RateLimited", retry_after: 1_200_000, global: false },
      1_200_000,
    );
    expect(translate(error)).toBe(
      "Too many attempts. Try again in 20 minutes.",
    );
    expect(
      translate({ type: "RateLimited", retry_after: 45_000, global: false }),
    ).toBe("Too many attempts. Try again in 1 minute.");
  });

  it("a short typed wait still says seconds", () => {
    expect(
      translate({ type: "RateLimited", retry_after: 1000, global: false }),
    ).toMatch(/Try again in 1 second\./);
  });
});

describe("admin actions", () => {
  it("asks for an authenticator app", () => {
    const error = new ApiError(403, "POST", "/admin/x", {
      type: "MfaRequired",
    });
    expect(translate(error)).toBe(
      "This admin action needs an authenticator app. Turn one on in Settings > My account, then try again.",
    );
  });
});

describe("stage and soundboard limits", () => {
  it("a full stage says what to do", () => {
    const error = new ApiError(400, "POST", "/channels/1/stage/speakers/2", {
      type: "TooManySpeakers",
      max: 50,
    });
    expect(translate(error)).toBe(
      "The stage has 50 speakers already. Send one back to the listeners first.",
    );
  });

  it("a full soundboard says what to do", () => {
    const error = new ApiError(400, "POST", "/servers/1/soundboard", {
      type: "TooManySounds",
      max: 16,
    });
    expect(translate(error)).toBe(
      "The soundboard has 16 sounds already. Remove one first.",
    );
  });

  it("all sticker slots used says what to do", () => {
    const error = new ApiError(400, "PUT", "/servers/1/stickers", {
      type: "TooManyStickers",
      max: 5,
    });
    expect(translate(error)).toBe(
      "This server has 5 stickers already. Remove one first.",
    );
  });

  it("a library sound added twice says so", () => {
    const error = new ApiError(
      409,
      "PUT",
      "/servers/1/soundboard/library/voice-go",
      {
        type: "SoundAlreadyAdded",
      },
    );
    expect(translate(error)).toBe("This sound is on the soundboard already.");
  });

  it("a library not stored yet asks to try again", () => {
    const error = new ApiError(
      503,
      "PUT",
      "/servers/1/soundboard/library/voice-go",
      {
        type: "SoundLibraryUnavailable",
      },
    );
    expect(translate(error)).toBe(
      "The sound library isn't ready yet. Try again in a minute.",
    );
  });
});

describe("a translated message with its cause", () => {
  it("shows the message and puts the server's answer under Details", () => {
    const cause = new ApiError(401, "POST", "/auth/session/login", {
      type: "InvalidToken",
    });
    const error = translatedError("This code didn't work.", cause);
    expect(translate(error)).toBe("This code didn't work.");
    expect(errorDetails(error)).toBe("InvalidToken");
  });

  it("without a cause there are no details: they repeated the words", () => {
    const error = translatedError("Plain words.");
    expect(translate(error)).toBe("Plain words.");
    expect(errorDetails(error)).toBeUndefined();
  });

  it("a plain-words error with a name of its own gives the title", () => {
    const error = translatedError("It is 22 MB. You can send up to 20 MB.");
    error.name = "File too large";
    expect(errorTitle(error)).toBe("File too large");
    // no name of its own, or not plain words: the usual title
    expect(errorTitle(translatedError("Plain words."))).toBeUndefined();
    const raw = new Error("technical");
    raw.name = "TypeError";
    expect(errorTitle(raw)).toBeUndefined();
  });
});

describe("commentary room", () => {
  it("says why a closed broadcast cannot be reopened", () => {
    const error = new ApiError(
      409,
      "POST",
      "/servers/1/tournaments/2/commentary/open",
      { type: "TournamentConflict", reason: "no_room" },
    );
    expect(translate(error)).toBe(
      "The commentary room isn't there any more, so the broadcast can't be reopened.",
    );
    expect(
      translate(
        new ApiError(409, "POST", "/servers/1/tournaments/2/commentary/open", {
          type: "TournamentConflict",
          reason: "commentary_off",
        }),
      ),
    ).toBe("The commentary room is turned off for this tournament.");
  });
});

describe("commentary daily limit and Zrzur's capacity", () => {
  const open = (reason: string) =>
    new ApiError(409, "POST", "/servers/1/tournaments/2/commentary/open", {
      type: "TournamentConflict",
      reason,
    });

  it("says the day's broadcast time is used up", () => {
    expect(translate(open("daily_limit"))).toBe(
      "The broadcast time for today is used up; it opens again tomorrow. Level 3 has no limit.",
    );
  });

  it("says Zrzur is busy", () => {
    expect(translate(open("instance_busy"))).toBe(
      "Zrzur is busy right now. Try again later.",
    );
  });

  it("tells Zrzur's full live rooms from a full room", () => {
    const join = (body: object) =>
      new ApiError(409, "POST", "/channels/1/join_call", {
        type: "CommentaryRoomFull",
        max: 25,
        ...body,
      });
    expect(translate(join({ instance: true }))).toBe(
      "Zrzur's live rooms are full right now. Try again later.",
    );
    expect(translate(join({}))).toBe(
      "The commentary room is full. Try again in a moment.",
    );
  });
});

describe("tournament edits at the same time", () => {
  it("says someone else changed the tournament", () => {
    expect(
      translate(
        new ApiError(409, "POST", "/servers/1/tournaments/2/state", {
          type: "TournamentConflict",
          reason: "busy",
        }),
      ),
    ).toBe("Someone else changed this tournament just now. Try again.");
  });
});

describe("linked account taken", () => {
  const taken = () =>
    new ApiError(409, "POST", "/users/@me/connections/twitch/finish", {
      type: "LinkedAccountTaken",
    });

  it("names the service the account is on", () => {
    for (const service of ["Twitch", "GitHub", "Steam", "Bluesky"])
      expect(translate(linkedServiceError(taken(), service))).toBe(
        `This ${service} account is already linked to another Zrzur account.`,
      );
  });

  it("names no service when it is not known", () => {
    expect(translate(taken())).toBe(
      "This account is already linked to another Zrzur account.",
    );
  });

  it("names the service that failed", () => {
    const failed = (type: string) =>
      new ApiError(502, "POST", "/users/@me/connections/github/finish", {
        type,
      });
    expect(
      translate(linkedServiceError(failed("LinkedSignInFailed"), "GitHub")),
    ).toBe("GitHub could not confirm the sign-in. Start again from Settings.");
    expect(
      translate(linkedServiceError(failed("LinkedServiceFailed"), "Twitch")),
    ).toBe("Twitch did not answer. Try again in a few minutes.");
    expect(translate(failed("LinkedServiceFailed"))).toBe(
      "The service did not answer. Try again in a few minutes.",
    );
  });

  it("leaves other errors as they are", () => {
    const other = new ApiError(502, "POST", "/x", {
      type: "LinkedRefreshTooSoon",
    });
    expect(linkedServiceError(other, "Twitch")).toBe(other);
  });
});
