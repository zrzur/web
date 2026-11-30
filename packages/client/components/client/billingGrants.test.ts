import { afterEach, describe, expect, it } from "vitest";

import {
  activePlusLimits,
  billingAvailable,
  myEntitlements,
  perksAvailable,
  plusActive,
  refreshBilling,
  resetBilling,
} from "./billing";
import { hasGrantsOnly, hasUnplacedGrants, levelShown } from "./billingShown";

const day = 86_400_000;
const later = new Date(Date.now() + 10 * day).toISOString();
const earlier = new Date(Date.now() - day).toISOString();

const limits = {
  message_length: 4000,
  attachments: 95_000_000,
  bots: 10,
  video_resolution: [1920, 1080],
  video_framerate: 60,
};

function plans(available: boolean, perks?: boolean) {
  return {
    available,
    ...(perks === undefined ? {} : { perks_available: perks }),
    checkout_available: available,
    test_mode: false,
    currency: "EUR",
    plus_price: 499,
    supercharge_price: 299,
    plus_free_supercharges: 1,
    free_server_emoji: 50,
    gift_months: [1, 3, 12],
    hq_lounge: false,
    free: { ...limits, message_length: 2000 },
    plus: limits,
    levels: [],
  };
}

function feather(source: string, server?: string) {
  return {
    _id: `${source}-${server ?? "none"}`,
    user_id: "me",
    ...(server ? { server_id: server } : {}),
    source,
    created_at: earlier,
    current_period_end: later,
    cancel_at_period_end: false,
    test: false,
  };
}

/** A client whose billing routes answer with `plan` and `overview` */
function client(plan: object, overview?: object) {
  const calls: string[] = [];
  return {
    calls,
    api: {
      get: async (path: string) => {
        calls.push(path);
        if (path === "/billing/plans") return plan;
        if (path === "/billing/@me") return overview;
        throw new Error(path);
      },
    },
  };
}

async function load(plan: object, overview?: object) {
  const c = client(plan, overview);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await refreshBilling(c as any);
  return c;
}

const grantPlus = {
  plus: {
    _id: "me",
    started_at: earlier,
    current_period_end: later,
    cancel_at_period_end: false,
    source: { type: "Grant" },
    test: true,
    status: "Active",
    provider_managed: false,
  },
  hide_badge: false,
  supercharges: [feather("Plus")],
};

afterEach(() => resetBilling());

describe("billing with the store off", () => {
  it("shows Plus given by staff, and its limits apply", async () => {
    const c = await load(plans(false, true), grantPlus);
    expect(c.calls).toContain("/billing/@me");
    expect(billingAvailable()).toBe(false);
    expect(perksAvailable()).toBe(true);
    expect(plusActive()).toBe(true);
    expect(activePlusLimits()?.message_length).toBe(4000);
    expect(hasGrantsOnly()).toBe(true);
  });

  it("never counts bought Plus while the store is off", async () => {
    await load(plans(false, true), {
      ...grantPlus,
      plus: { ...grantPlus.plus, source: { type: "Purchase" } },
    });
    expect(plusActive()).toBe(false);
    expect(activePlusLimits()).toBeUndefined();
    expect(hasGrantsOnly()).toBe(false);
  });

  it("counts given Feathers that are not on a server yet", async () => {
    await load(plans(false, true), {
      hide_badge: false,
      supercharges: [feather("Grant"), feather("Grant", "server")],
    });
    expect(plusActive()).toBe(false);
    expect(hasGrantsOnly()).toBe(true);
    expect(hasUnplacedGrants()).toBe(true);
  });

  it("shows a server's level only when given Feathers raised it", async () => {
    await load(plans(false, true), { hide_badge: false, supercharges: [] });
    expect(levelShown(0)).toBe(false);
    expect(levelShown(undefined)).toBe(false);
    expect(levelShown(1)).toBe(true);
    expect(hasGrantsOnly()).toBe(false);
  });

  it("ended Plus doesn't count", async () => {
    await load(plans(false, true), {
      ...grantPlus,
      plus: { ...grantPlus.plus, current_period_end: earlier },
    });
    expect(plusActive()).toBe(false);
  });
});

describe("Plus with the Zrzur Staff badge", () => {
  it("counts in every mode, with or without a subscription record", async () => {
    await load(plans(false, true), {
      hide_badge: false,
      supercharges: [],
      staff: true,
    });
    expect(plusActive()).toBe(true);
    expect(activePlusLimits()?.message_length).toBe(4000);
    expect(hasGrantsOnly()).toBe(true);
  });
});

describe("limits the server worked out", () => {
  it("are loaded from the server, also with the store off", async () => {
    const c = client(plans(false, true), {
      hide_badge: false,
      supercharges: [],
    });
    const get = c.api.get;
    c.api.get = async (path: string) =>
      path === "/billing/entitlements"
        ? {
            plus: true,
            plus_source: "staff",
            message_length: 4000,
            attachments: 95e6,
            bots: 10,
            video_resolution: [1920, 1080],
            video_framerate: 60,
            voice_bitrate: 64000,
            server_level: 0,
          }
        : get(path);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await refreshBilling(c as any);
    expect(myEntitlements()?.plus_source).toBe("staff");
    expect(myEntitlements()?.message_length).toBe(4000);
  });

  it("stay unknown on servers without the route", async () => {
    await load(plans(true, true), { hide_badge: false, supercharges: [] });
    expect(myEntitlements()).toBeUndefined();
  });
});

describe("billing fully off, or an older server", () => {
  it("loads nothing more when perks can't apply", async () => {
    const c = await load(plans(false, false), grantPlus);
    expect(c.calls).not.toContain("/billing/@me");
    expect(plusActive()).toBe(false);
    expect(levelShown(2)).toBe(false);
  });

  it("follows `available` when the server doesn't send the field", async () => {
    const c = await load(plans(false), grantPlus);
    expect(c.calls).not.toContain("/billing/@me");
    expect(perksAvailable()).toBe(false);
  });
});

describe("billing with the store on", () => {
  it("counts bought and given Plus alike", async () => {
    await load(plans(true, true), {
      ...grantPlus,
      plus: { ...grantPlus.plus, source: { type: "Purchase" } },
    });
    expect(plusActive()).toBe(true);
    expect(hasGrantsOnly()).toBe(false);
    expect(levelShown(0)).toBe(true);
  });
});
