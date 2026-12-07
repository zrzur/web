/**
 * The rules of an application form, as the server checks them
 * (`check_form` in applications.rs), and small helpers of the screens:
 * kept apart so they can be tested on their own. They only spare people a
 * round trip; the server decides.
 */
import type { TicketForm } from "@revolt/app/interface/settings/server/tickets/api";
import type { ComponentBlock } from "@revolt/app/interface/settings/server/tickets/design";
import type { Field } from "@revolt/app/interface/settings/server/tickets/form";

import {
  type Application,
  type ApplicationForm,
  DEFAULT_PENDING,
  FORM_ID,
  MAX_DESCRIPTION,
  MAX_QUESTIONS,
  MAX_TITLE,
  emptyQuestions,
} from "./applicationApi";

/** Why a form can't be saved yet */
export type FormProblem =
  | "title"
  | "title_long"
  | "description_long"
  | "no_questions"
  | "too_many_questions"
  | "too_many_roles"
  | "file_upload";

/** The fields of a form (its questions), without its words */
export const questionsOf = (form: TicketForm) =>
  form.components.filter((block): block is Field => block.type === "Field");

/** What stops the form from being saved, besides its questions' own rules */
export function formProblems(
  form: ApplicationForm,
  limits: { questions?: number; roles?: number } = {},
): FormProblem[] {
  const out: FormProblem[] = [];
  const title = form.title.trim();
  if (!title) out.push("title");
  if (title.length > MAX_TITLE) out.push("title_long");
  if ((form.description ?? "").trim().length > MAX_DESCRIPTION)
    out.push("description_long");
  const questions = questionsOf(form.form);
  if (!questions.length) out.push("no_questions");
  if (
    questions.length >
    Math.min(limits.questions ?? MAX_QUESTIONS, MAX_QUESTIONS)
  )
    out.push("too_many_questions");
  if (limits.roles !== undefined && form.roles_on_accept.length > limits.roles)
    out.push("too_many_roles");
  if (
    questions.some(
      (block) =>
        block.type === "Field" && block.component.type === "FileUpload",
    )
  )
    out.push("file_upload");
  return out;
}

/** A new, empty form */
export function emptyForm(server: string): ApplicationForm {
  return {
    _id: "",
    server,
    title: "",
    description: "",
    form: emptyQuestions(),
    roles_on_accept: [],
    reviewer_roles: [],
    requirements: {
      min_account_age_days: 0,
      min_member_days: 0,
      roles_any: [],
    },
    cooldown_days: 7,
    max_pending: DEFAULT_PENDING,
    open: true,
    panel: null,
  };
}

/**
 * The form as the person applying fills it in: its description and what it
 * asks of them first (in words, as text blocks), then its questions. It is
 * shown in the same window as a ticket's or a bot's form.
 */
export function applyModal(form: ApplicationForm, rules: string[]): TicketForm {
  const intro: ComponentBlock[] = [];
  const description = (form.description ?? "").trim();
  if (description) intro.push({ type: "Text", content: description });
  if (rules.length)
    intro.push({
      type: "Text",
      content: rules.map((line) => `- ${line}`).join("\n"),
    });
  return {
    custom_id: FORM_ID,
    title: form.title.slice(0, 45),
    components: [...intro, ...form.form.components],
  };
}

/** Whole days since a moment */
export const daysSince = (ms: number, now = Date.now()) =>
  Number.isNaN(ms) ? NaN : Math.floor((now - ms) / 86_400_000);

/** The votes, counted */
export function tally(votes: Application["votes"] = []) {
  let yes = 0;
  let no = 0;
  for (const vote of votes) {
    if (vote.vote === "Yes") yes++;
    else if (vote.vote === "No") no++;
  }
  return { yes, no };
}
