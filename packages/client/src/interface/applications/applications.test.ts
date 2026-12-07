import { describe, expect, it } from "vitest";

import {
  applicationFormOf,
  isApplicationAction,
} from "../../../components/app/interface/channels/text/interactions/applicationActions";

import { serverAppsApi } from "../../../components/app/interface/settings/server/apps/api";

import { limitOf, perkLocked, perksOf } from "../perks/serverPerks";

import {
  FORM_ID,
  applicationApi,
  applicationOf,
  formBody,
  formListOf,
  formOf,
  pageOf,
  query,
  sentAt,
  settingsOf,
  ulidTime,
  viewOf,
} from "./applicationApi";
import {
  applyModal,
  daysSince,
  emptyForm,
  formProblems,
  questionsOf,
  tally,
} from "./rules";

const field = (label: string) => ({
  type: "Field" as const,
  label,
  component: {
    type: "TextInput" as const,
    custom_id: label,
    style: "Short" as const,
  },
});

function sample() {
  const form = emptyForm("S");
  form.title = "Staff application";
  form.description = "Help us run the server.";
  form.form = {
    custom_id: FORM_ID,
    title: "",
    components: [
      { type: "Text", content: "  " },
      field("Why you?"),
      field("Your time zone"),
    ] as never,
  };
  return form;
}

describe("form rules", () => {
  it("asks for a title and a question", () => {
    expect(formProblems(emptyForm("S"))).toEqual(["title", "no_questions"]);
    expect(formProblems(sample())).toEqual([]);
  });

  it("follows the server's limits", () => {
    const form = sample();
    form.roles_on_accept = ["a", "b"];
    expect(formProblems(form, { questions: 1, roles: 1 })).toEqual([
      "too_many_questions",
      "too_many_roles",
    ]);
    // never more than the server's ceiling of 25
    expect(formProblems(form, { questions: 99 })).toEqual([]);
  });

  it("refuses file uploads and long words", () => {
    const form = sample();
    form.title = "x".repeat(65);
    form.form.components.push({
      type: "Field",
      label: "File",
      component: { type: "FileUpload", custom_id: "f" },
    } as never);
    expect(formProblems(form)).toEqual(["title_long", "file_upload"]);
  });

  it("counts fields, not words", () => {
    expect(questionsOf(sample().form)).toHaveLength(2);
  });

  it("puts the description and the rules before the questions", () => {
    const modal = applyModal(sample(), ["Account at least 7 days old"]);
    expect(modal.custom_id).toBe(FORM_ID);
    expect(modal.title).toBe("Staff application");
    expect(modal.components.slice(0, 2)).toEqual([
      { type: "Text", content: "Help us run the server." },
      { type: "Text", content: "- Account at least 7 days old" },
    ]);
    expect(modal.components).toHaveLength(5);
  });

  it("counts votes and days", () => {
    expect(
      tally([
        { user: "a", vote: "Yes", at: "" },
        { user: "b", vote: "No", at: "" },
        { user: "c", vote: "Yes", at: "" },
      ] as never),
    ).toEqual({ yes: 2, no: 1 });
    expect(daysSince(0, 3 * 86_400_000 + 5)).toBe(3);
    expect(daysSince(NaN)).toBeNaN();
  });
});

describe("what the server sends", () => {
  it("reads a form with missing parts", () => {
    const form = formOf({ _id: "F", title: "T", open: true });
    expect(form.form.components).toEqual([]);
    expect(form.max_pending).toBe(50);
    expect(form.requirements.roles_any).toEqual([]);
    expect(form.panel).toBeNull();
  });

  it("reads the form list, the page and a view", () => {
    const list = formListOf({
      forms: [{ _id: "F", open: true }],
      manager: false,
      reviews: ["F"],
    });
    expect(list.forms[0]._id).toBe("F");
    expect(list.reviews).toEqual(["F"]);

    const page = pageOf({
      applications: [{ _id: "A", status: "Refused", answers: [] }],
      users: [{ _id: "U", username: "u" }],
      members: [],
      pending: 4,
    });
    expect(page.applications[0].status).toBe("Refused");
    expect(page.users).toHaveLength(1);
    expect(page.pending).toBe(4);

    const view = viewOf({ application: { _id: "A" }, reviewer: true });
    expect(view.application._id).toBe("A");
    expect(view.application.status).toBe("Pending");
    expect(view.reviewer).toBe(true);
  });

  it("keeps an applicant's view without votes or notes", () => {
    const application = applicationOf({
      _id: "01ARZ3NDEKTSV4RRFFQ69G5FAV",
      answers: [{ question: "q", label: "Q", value: "A" }],
    });
    expect(application.votes).toEqual([]);
    expect(application.notes).toEqual([]);
    expect(sentAt(application)).toBe(ulidTime("01ARZ3NDEKTSV4RRFFQ69G5FAV"));
  });

  it("reads the server's settings", () => {
    expect(settingsOf(undefined)).toEqual({
      enabled: false,
      reviewer_roles: [],
      log_channel: null,
    });
    expect(settingsOf({ enabled: true, log_channel: "C" }).log_channel).toBe(
      "C",
    );
  });

  it("knows a ULID's time", () => {
    expect(ulidTime("01ARYZ6S41TSV4RRFFQ69G5FAV")).toBe(1469918176385);
    expect(ulidTime("!!")).toBeNaN();
  });
});

describe("what the app sends", () => {
  it("sends a clean form with the form's id and title", () => {
    const body = formBody(sample());
    expect(body.form.custom_id).toBe(FORM_ID);
    expect(body.form.title).toBe("Staff application");
    // empty words are left out
    expect(body.form.components).toHaveLength(2);
    expect(body.description).toBe("Help us run the server.");
  });

  it("builds a query without empty values", () => {
    expect(query({ status: "Pending", after: undefined, limit: 50 })).toBe(
      "?status=Pending&limit=50",
    );
    expect(query({})).toBe("");
  });
});

describe("panel buttons", () => {
  it("knows the apply ids", () => {
    expect(isApplicationAction("za:apply:F")).toBe(true);
    expect(isApplicationAction("za:apply")).toBe(true);
    expect(isApplicationAction("zt:open")).toBe(false);
    expect(applicationFormOf("za:apply:F")).toBe("F");
    expect(applicationFormOf("za:apply", ["G"])).toBe("G");
    expect(applicationFormOf("za:apply:")).toBeUndefined();
  });
});

describe("perks", () => {
  it("reads flat and nested limits alike", () => {
    const flat = perksOf({
      level: 0,
      application_forms: 1,
      application_votes: false,
    });
    const nested = perksOf({
      level: 0,
      limits: { application_forms: 1, application_votes: false },
    });
    for (const perks of [flat, nested]) {
      expect(perks.level).toBe(0);
      expect(limitOf(perks, "application_forms").max).toBe(1);
      expect(limitOf(perks, "application_forms").raised).toBe(true);
      expect(perkLocked(perks, "application_votes")).toBe(true);
    }
    const top = perksOf({
      level: 3,
      application_forms: 20,
      application_votes: true,
    });
    expect(limitOf(top, "application_forms").raised).toBe(false);
    expect(perkLocked(top, "application_votes")).toBe(false);
    // unknown: the server decides
    expect(perkLocked(perksOf(undefined), "application_votes")).toBe(false);
  });
});

describe("routes", () => {
  /** A client that records `METHOD path` and answers nothing */
  const recording = () => {
    const calls: string[] = [];
    const record = (method: string) => (path: string) => {
      calls.push(`${method} ${path}`);
      return Promise.resolve(undefined);
    };
    const client = {
      api: {
        raw: (method: string, path: string) => record(method)(path),
        get: record("get"),
        delete: record("delete"),
        put: record("put"),
      },
    };
    return { calls, client: client as never };
  };

  it("sends server applications to /member_applications", async () => {
    const { calls, client } = recording();
    const api = applicationApi(client);
    await api.forms("S").catch(() => {});
    await api.createForm("S", {} as never).catch(() => {});
    await api.editForm("S", "F", {}).catch(() => {});
    await api.deleteForm("S", "F");
    await api.postPanel("S", "F", "C").catch(() => {});
    await api.apply("S", "F", []).catch(() => {});
    await api.list("S", { status: "Pending" }).catch(() => {});
    await api.get("S", "A").catch(() => {});
    await api.vote("S", "A", "Yes").catch(() => {});
    await api.note("S", "A", "n").catch(() => {});
    await api.accept("S", "A").catch(() => {});
    await api.refuse("S", "A").catch(() => {});
    await api.withdraw("S", "A");
    await api.mine().catch(() => {});
    expect(calls).toEqual([
      "get /servers/S/member_applications/forms",
      "post /servers/S/member_applications/forms",
      "patch /servers/S/member_applications/forms/F",
      "delete /servers/S/member_applications/forms/F",
      "post /servers/S/member_applications/forms/F/panel",
      "post /servers/S/member_applications/forms/F/apply",
      "get /servers/S/member_applications?status=Pending",
      "get /servers/S/member_applications/A",
      "post /servers/S/member_applications/A/vote",
      "post /servers/S/member_applications/A/notes",
      "post /servers/S/member_applications/A/accept",
      "post /servers/S/member_applications/A/refuse",
      "delete /servers/S/member_applications/A",
      "get /users/@me/applications",
    ]);
  });

  it("leaves the bot platform's installed apps on /applications", async () => {
    const { calls, client } = recording();
    await serverAppsApi.installed(client, "S").catch(() => {});
    await serverAppsApi.remove(client, "S", "B");
    await serverAppsApi.commands(client, "S", "B").catch(() => {});
    await serverAppsApi.rules(client, "S", "B").catch(() => {});
    await serverAppsApi.saveRules(client, "S", "B", undefined, []);
    expect(calls).toEqual([
      "get /servers/S/applications",
      "delete /servers/S/applications/B",
      "get /servers/S/applications/B/commands",
      "get /servers/S/applications/B/permissions",
      "put /servers/S/applications/B/permissions",
    ]);
  });
});
