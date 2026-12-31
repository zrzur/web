import { For, Show, createEffect, createSignal, on } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { TranslatedError, useError } from "@revolt/i18n/errors";
import {
  Button,
  FloatingSelect,
  MenuItem,
  SettingsNote,
  SettingsRow,
  SettingsSection,
  TextField,
  Toggle,
  useSnackbar,
} from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import {
  type ApplicationForm,
  MAX_AGE_DAYS,
  MAX_COOLDOWN,
  MAX_DESCRIPTION,
  MAX_FORM_BLOCKS,
  MAX_PENDING,
  MAX_QUESTIONS,
  MAX_TITLE,
  applicationApi,
  formBody,
} from "../../../../../../src/interface/applications/applicationApi";
import { createFormDraft } from "../../../../../../src/interface/applications/formDraft";
import { useApplicationLabels } from "../../../../../../src/interface/applications/labels";
import {
  applyModal,
  emptyForm,
  formProblems,
  questionsOf,
} from "../../../../../../src/interface/applications/rules";
import {
  dropForm,
  keepForm,
  serverForms,
} from "../../../../../../src/interface/applications/store";
import { LimitHint } from "../../../../../../src/interface/perks/LevelLock";
import {
  limitOf,
  serverPerks,
} from "../../../../../../src/interface/perks/serverPerks";
import { openLocalForm } from "../../../channels/text/interactions/store";
import { useSettingsNavigation } from "../../Settings";
import { ConfirmDialog } from "../ConfirmDialog";
import { Anchor, PageWithAside, ReadOnlyNote, missing } from "../layout";
import { PageSave, usePageSaveRegistration } from "../pageSave";
import {
  FormBuilder,
  formProblems as questionProblems,
} from "../tickets/FormBuilder";
import { KIND_ICONS, isRequired, kindOf } from "../tickets/form";
import { RoleChips } from "./RoleChips";

/**
 * One application form (`applications/<form>`, or `applications/new`):
 * its title and description, its questions (drag to reorder), the roles
 * it gives, its reviewers, who may apply and how often, and its panel
 * message. Beside it, the form as people will see it; on phones the
 * preview comes after the form. Saved with the page's one save bar.
 */
export function ApplicationFormPage(props: { server: Server; formId: string }) {
  return (
    <PageSave>
      <FormPage server={props.server} formId={props.formId} />
    </PageSave>
  );
}

function FormPage(props: { server: Server; formId: string }) {
  const { t } = useLingui();
  const client = useClient();
  const errorText = useError();
  const snackbar = useSnackbar();
  const labels = useApplicationLabels();
  const { navigate } = useSettingsNavigation();

  // a new form, once saved, is edited from then on (the page also moves
  // to its address, which keeps the same form)
  const [savedId, setSavedId] = createSignal<string>();
  const formId = () =>
    props.formId === "new" ? (savedId() ?? props.formId) : props.formId;
  const isNew = () => formId() === "new";
  const canManage = () => props.server.havePermission("ManageServer");
  const forms = () => serverForms(client(), props.server.id);
  const stored = (): ApplicationForm | undefined =>
    isNew()
      ? emptyForm(props.server.id)
      : forms().find((form) => form._id === formId());

  const perks = () => serverPerks(client(), props.server.id);
  const questionLimit = () => limitOf(perks(), "application_questions");
  const roleLimit = () => limitOf(perks(), "application_roles");

  // the copy being edited: it takes the saved form once that has loaded,
  // and counts as changed only while it differs from it
  const edit = createFormDraft(stored, () => emptyForm(props.server.id));
  const { draft, setDraft, dirty } = edit;
  const set = <K extends keyof ApplicationForm>(
    key: K,
    value: ApplicationForm[K],
  ) => setDraft((now) => ({ ...now, [key]: value }));
  const setRequirement = (
    key: keyof ApplicationForm["requirements"],
    value: number | string[],
  ) =>
    setDraft((now) => ({
      ...now,
      requirements: { ...now.requirements, [key]: value },
    }));

  // a server that lost its level keeps what it had; only more is refused
  const questionMax = () =>
    Math.min(
      MAX_QUESTIONS,
      Math.max(
        questionLimit().max ?? MAX_QUESTIONS,
        stored() ? questionsOf(stored()!.form).length : 0,
      ),
    );
  const roleMax = () =>
    roleLimit().max === undefined
      ? undefined
      : Math.max(roleLimit().max!, stored()?.roles_on_accept.length ?? 0);
  const problems = () =>
    formProblems(draft(), {
      questions: questionMax(),
      roles: roleMax(),
    });
  // the questions as the ticket form editor checks them (the title is the
  // form's own, checked above)
  const questionIssues = () =>
    questionProblems(
      { ...draft().form, title: draft().title.trim() || "-" },
      {
        title: "",
        label: t`Every field needs a question.`,
        options: t`Every choice needs words and a value of its own.`,
        none: "",
        range: t`A field asks for more than it offers, or its least is above its most.`,
      },
    ).filter(Boolean);

  const [saving, setSaving] = createSignal(false);
  const [error, setError] = createSignal<unknown>();

  async function save() {
    if (!canManage() || problems().length || questionIssues().length) return;
    setSaving(true);
    setError(undefined);
    try {
      const api = applicationApi(client());
      const body = formBody(draft());
      const created = isNew();
      const kept = created
        ? await api.createForm(props.server.id, body)
        : await api.editForm(
            props.server.id,
            formId(),
            changedOnly(body, formBody(stored()!)),
          );
      const next = kept._id ? kept : { ...draft(), _id: formId() };
      keepForm(props.server.id, next);
      edit.saved(next);
      if (created && next._id) {
        // nothing is unsaved any more: the page may move to the form's
        // address, and a second save edits this form
        setSavedId(next._id);
        setSaving(false);
        navigate(`applications/${next._id}`);
      }
    } catch (err) {
      setError(err);
      throw err;
    } finally {
      setSaving(false);
    }
  }

  usePageSaveRegistration({
    dirty: () => canManage() && dirty(),
    saving,
    error: () => (error() ? errorText(error()) : undefined),
    canSave: () => !problems().length && !questionIssues().length,
    reset: edit.reset,
    save,
  });

  // the panel message with the Apply button
  const textChannels = () =>
    props.server.channels.filter(
      (channel) => channel.type === "TextChannel" && !channel.voice,
    );
  /** Where the panel was posted, by name, or nothing */
  const postedIn = () => {
    const id = stored()?.panel?.channel;
    return id
      ? (props.server.channels.find((channel) => channel.id === id)?.name ??
          undefined)
      : undefined;
  };
  const [panelChannel, setPanelChannel] = createSignal("");
  const [panelLabel, setPanelLabel] = createSignal("");
  createEffect(on(stored, (now) => setPanelChannel(now?.panel?.channel ?? "")));
  const [posting, setPosting] = createSignal(false);
  async function postPanel() {
    if (!panelChannel()) return;
    setPosting(true);
    setError(undefined);
    try {
      const kept = await applicationApi(client()).postPanel(
        props.server.id,
        formId(),
        panelChannel(),
        panelLabel().trim() || undefined,
      );
      if (kept._id) keepForm(props.server.id, kept);
      snackbar.show({
        message: t`The panel was posted.`,
        replaceActive: true,
      });
    } catch (err) {
      setError(err);
    } finally {
      setPosting(false);
    }
  }

  const [deleting, setDeleting] = createSignal(false);
  async function remove() {
    await applicationApi(client()).deleteForm(props.server.id, formId());
    dropForm(props.server.id, formId());
    setDeleting(false);
    navigate("applications");
  }

  // the preview: the form as people get it, with what it asks of them
  const roleName = (id: string) => props.server.roles.get(id)?.name;
  const rules = () => labels.rules(draft(), roleName);
  const questions = () => questionsOf(draft().form);
  const previewChannel = () => textChannels()[0]?.id;
  function tryIt() {
    const channel = previewChannel();
    if (!channel) return;
    openLocalForm(
      channel,
      applyModal(draft(), rules()) as never,
      async () => {
        // a try: nothing is sent anywhere
      },
      { trial: true },
    );
  }
  const rank = () =>
    props.server.owner?.self ? undefined : props.server.member?.ranking;

  return (
    <Show
      when={stored()}
      fallback={
        <SettingsNote>
          <Trans>This form is not there any more.</Trans>
        </SettingsNote>
      }
    >
      <PageWithAside
        aside={
          <Preview data-testid="application-form-preview">
            <PreviewLabel>
              <Icon name="eye" size={16} />
              <Trans>Preview</Trans>
            </PreviewLabel>
            <PreviewTitle dir="auto">
              {draft().title || t`Untitled form`}
            </PreviewTitle>
            <Show when={draft().description}>
              <PreviewText dir="auto">{draft().description}</PreviewText>
            </Show>
            <Show when={rules().length}>
              <PreviewRules>
                <For each={rules()}>{(line) => <li dir="auto">{line}</li>}</For>
              </PreviewRules>
            </Show>
            <Show
              when={questions().length}
              fallback={
                <PreviewText>
                  <Trans>The questions you add show here.</Trans>
                </PreviewText>
              }
            >
              <PreviewQuestions>
                <For each={questions()}>
                  {(question) => (
                    <li>
                      <PreviewKind>
                        <Icon
                          name={
                            question.type === "Field"
                              ? KIND_ICONS[kindOf(question.component)]
                              : "text-aa"
                          }
                          size={14}
                        />
                      </PreviewKind>
                      <span dir="auto">
                        {(question.type === "Field" && question.label) ||
                          t`Untitled question`}
                      </span>
                      <Show
                        when={
                          question.type === "Field" &&
                          question.component.type !== "Checkbox" &&
                          isRequired(question.component)
                        }
                      >
                        <PreviewRequired aria-label={t`Required`}>
                          *
                        </PreviewRequired>
                      </Show>
                    </li>
                  )}
                </For>
              </PreviewQuestions>
              <Show when={previewChannel()}>
                <Button
                  size="sm"
                  variant="tonal"
                  isDisabled={!!problems().length || !!questionIssues().length}
                  data-testid="application-form-try"
                  onPress={tryIt}
                >
                  <Trans>Try the form</Trans>
                </Button>
              </Show>
            </Show>
          </Preview>
        }
      >
        <Show when={!canManage()}>
          <ReadOnlyNote>
            <Trans>Only people who can manage the server change forms.</Trans>
          </ReadOnlyNote>
        </Show>

        <Anchor
          id="form"
          needs={missing(props.server, "ManageServer")}
          title={<Trans>Form</Trans>}
        >
          <SettingsSection>
            <Inside>
              <TextField
                label={t`Title`}
                maxlength={MAX_TITLE}
                counter
                disabled={!canManage()}
                value={draft().title}
                placeholder={t`Staff application`}
                data-testid="application-form-title"
                onInput={(e) => set("title", e.currentTarget.value)}
              />
              <TextField
                label={t`Description`}
                autosize
                maxlength={MAX_DESCRIPTION}
                counter
                disabled={!canManage()}
                value={draft().description}
                placeholder={t`What this is for and what you expect.`}
                onInput={(e) => set("description", e.currentTarget.value)}
              />
            </Inside>
            <SettingsRow
              icon={<Icon name="sign-in" size={20} />}
              title={<Trans>Open for applications</Trans>}
              description={
                <Trans>When closed, nobody can apply with this form.</Trans>
              }
              disabled={!canManage()}
              onClick={() => set("open", !draft().open)}
              control={(ids) => (
                <Toggle
                  checked={draft().open}
                  disabled={!canManage()}
                  onChange={() => set("open", !draft().open)}
                  aria-labelledby={ids.labelId}
                />
              )}
            />
          </SettingsSection>
        </Anchor>

        <Anchor
          id="questions"
          title={<Trans context="server applications">Questions</Trans>}
          description={
            <Trans>
              Text, choices, members, roles, channels, pictures or files. Drag
              to reorder.
            </Trans>
          }
        >
          <SettingsSection>
            <Inside>
              <FormBuilder
                value={draft().form}
                maxFields={questionMax()}
                maxBlocks={MAX_FORM_BLOCKS}
                draggable
                hideTitle
                allowFiles
                disabled={!canManage()}
                onChange={(form) => set("form", form)}
              />
              {/* the builder counts the questions; this only offers more */}
              <Show when={questionLimit().raised}>
                <LimitHint
                  max={questionLimit().max}
                  raised
                  server={props.server}
                  onOpen={() => navigate("wings")}
                  testId="application-questions-limit"
                />
              </Show>
            </Inside>
          </SettingsSection>
        </Anchor>

        <Anchor
          id="accept"
          title={<Trans>When accepted</Trans>}
          description={
            <Trans>
              These roles are given at once, and the applicant gets a message.
            </Trans>
          }
        >
          <SettingsSection>
            <Inside>
              <RoleChips
                server={props.server}
                chosen={draft().roles_on_accept}
                max={roleMax()}
                rankLimit={rank()}
                disabled={!canManage()}
                testId="application-roles"
                onChange={(roles) => set("roles_on_accept", roles)}
              />
              <LimitHint
                max={roleLimit().max}
                raised={roleLimit().raised}
                server={props.server}
                onOpen={() => navigate("wings")}
                testId="application-roles-limit"
              />
            </Inside>
          </SettingsSection>
        </Anchor>

        <Anchor
          id="reviewers"
          title={<Trans>Reviewers of this form</Trans>}
          description={
            <Trans>
              Besides the server's reviewers, members with these roles decide
              applications to this form.
            </Trans>
          }
        >
          <SettingsSection>
            <Inside>
              <RoleChips
                server={props.server}
                chosen={draft().reviewer_roles}
                disabled={!canManage()}
                onChange={(roles) => set("reviewer_roles", roles)}
              />
            </Inside>
          </SettingsSection>
        </Anchor>

        <Anchor
          id="who"
          title={<Trans>Who can apply</Trans>}
          description={
            <Trans>
              People who don't meet these see why before they start.
            </Trans>
          }
        >
          <SettingsSection>
            <Inside>
              <Pair>
                <TextField
                  label={t`Account age in days (at least)`}
                  type="number"
                  min={0}
                  max={MAX_AGE_DAYS}
                  disabled={!canManage()}
                  value={draft().requirements.min_account_age_days}
                  onInput={(e) =>
                    setRequirement(
                      "min_account_age_days",
                      clamp(e.currentTarget.value, 0, MAX_AGE_DAYS),
                    )
                  }
                />
                <TextField
                  label={t`Days as a member (at least)`}
                  type="number"
                  min={0}
                  max={MAX_AGE_DAYS}
                  disabled={!canManage()}
                  value={draft().requirements.min_member_days}
                  onInput={(e) =>
                    setRequirement(
                      "min_member_days",
                      clamp(e.currentTarget.value, 0, MAX_AGE_DAYS),
                    )
                  }
                />
                <TextField
                  label={t`Days before applying again after a refusal`}
                  type="number"
                  min={0}
                  max={MAX_COOLDOWN}
                  disabled={!canManage()}
                  value={draft().cooldown_days}
                  onInput={(e) =>
                    set(
                      "cooldown_days",
                      clamp(e.currentTarget.value, 0, MAX_COOLDOWN),
                    )
                  }
                />
                <TextField
                  label={t`Waiting applications at most`}
                  type="number"
                  min={1}
                  max={MAX_PENDING}
                  disabled={!canManage()}
                  value={draft().max_pending}
                  onInput={(e) =>
                    set(
                      "max_pending",
                      clamp(e.currentTarget.value, 1, MAX_PENDING),
                    )
                  }
                />
              </Pair>
              <Field>
                <FieldLabel>
                  <Trans>Only members with one of these roles (optional)</Trans>
                </FieldLabel>
                <RoleChips
                  server={props.server}
                  chosen={draft().requirements.roles_any}
                  disabled={!canManage()}
                  onChange={(roles) => setRequirement("roles_any", roles)}
                />
              </Field>
            </Inside>
          </SettingsSection>
        </Anchor>

        <Show when={!isNew()}>
          <Anchor
            id="panel"
            title={<Trans>Panel message</Trans>}
            description={
              <Trans>
                A message with the form's title, description and an Apply
                button. Posting it again moves it to the channel chosen.
              </Trans>
            }
          >
            <SettingsSection>
              <Inside>
                <Pair>
                  <Field>
                    <FieldLabel>
                      <Trans>Channel</Trans>
                    </FieldLabel>
                    <FloatingSelect
                      aria-label={t`Channel`}
                      value={panelChannel() || "none"}
                      disabled={!canManage()}
                      onChange={(e) => {
                        const value = e.currentTarget.value;
                        setPanelChannel(value === "none" ? "" : value);
                      }}
                    >
                      <MenuItem value="none">
                        <Trans>Choose a channel</Trans>
                      </MenuItem>
                      <For each={textChannels()}>
                        {(channel) => (
                          <MenuItem value={channel.id}>
                            {`#${channel.name}`}
                          </MenuItem>
                        )}
                      </For>
                    </FloatingSelect>
                  </Field>
                  <Field>
                    <FieldLabel>
                      <Trans>Button label</Trans>
                    </FieldLabel>
                    <TextField
                      aria-label={t`Button label`}
                      placeholder={t({
                        message: "Apply",
                        context: "server applications",
                      })}
                      maxlength={40}
                      disabled={!canManage()}
                      value={panelLabel()}
                      onInput={(e) => setPanelLabel(e.currentTarget.value)}
                    />
                  </Field>
                </Pair>
                <PanelFoot>
                  <PanelState data-posted={postedIn() ? "" : undefined}>
                    <Icon
                      name={postedIn() ? "check-circle" : "info"}
                      size={16}
                    />
                    <Show
                      when={postedIn()}
                      fallback={<Trans>Not posted yet</Trans>}
                    >
                      {(name) => <Trans>Posted in #{name()}</Trans>}
                    </Show>
                  </PanelState>
                  <Button
                    size="sm"
                    variant="tonal"
                    isDisabled={
                      !canManage() || !panelChannel() || posting() || dirty()
                    }
                    data-testid="application-post-panel"
                    onPress={() => void postPanel()}
                  >
                    <Show
                      when={stored()?.panel?.channel}
                      fallback={<Trans>Post panel</Trans>}
                    >
                      <Trans>Post again</Trans>
                    </Show>
                  </Button>
                </PanelFoot>
              </Inside>
            </SettingsSection>
          </Anchor>

          <Anchor id="delete" title={<Trans>Delete this form</Trans>}>
            <SettingsSection>
              <SettingsRow
                icon={<Icon name="trash" size={20} />}
                title={<Trans>Delete form</Trans>}
                description={
                  <Trans>
                    Its panel message and every application sent with it are
                    deleted.
                  </Trans>
                }
                danger
                disabled={!canManage()}
                onClick={() => setDeleting(true)}
              />
            </SettingsSection>
          </Anchor>
        </Show>

        <Show when={problems().length && (dirty() || isNew())}>
          <Issues role="status" data-testid="application-form-problems">
            <For each={problems()}>
              {(problem) => (
                <li>
                  <Icon name="warning-circle" size={16} />
                  {labels.formProblem(problem)}
                </li>
              )}
            </For>
          </Issues>
        </Show>

        <Show when={error()}>
          <SettingsNote>
            <TranslatedError error={error()} />
          </SettingsNote>
        </Show>
      </PageWithAside>

      <Show when={deleting()}>
        <ConfirmDialog
          title={<Trans>Delete this form?</Trans>}
          confirm={<Trans>Delete</Trans>}
          onConfirm={remove}
          onClose={() => setDeleting(false)}
        >
          <Trans>
            Its panel message and every application sent with it are deleted.
            This can't be undone.
          </Trans>
        </ConfirmDialog>
      </Show>
    </Show>
  );
}

/**
 * Only what changed in an edit: a server that lost its level may keep a
 * form above the free limits as long as that part is left alone
 */
export function changedOnly<T extends Record<string, unknown>>(
  next: T,
  before: T,
): Partial<T> {
  return Object.fromEntries(
    Object.entries(next).filter(
      ([key, value]) => JSON.stringify(value) !== JSON.stringify(before[key]),
    ),
  ) as Partial<T>;
}

/** A whole number within bounds, from a field */
function clamp(text: string, min: number, max: number) {
  const n = Math.floor(Number(text));
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

const Inside = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    padding: "16px",
    _phone: { padding: "12px" },
  },
});

const Pair = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
    gap: "12px",
    alignItems: "end",
    // a menu as tall as the text box beside it
    "& [aria-haspopup=menu]": { minHeight: "44px" },
    _phone: { gridTemplateColumns: "minmax(0, 1fr)" },
  },
});

const Field = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "8px", minWidth: 0 },
});

const FieldLabel = styled("span", {
  base: {
    fontSize: "12px",
    fontWeight: 700,
    color: "var(--z-fg-secondary)",
  },
});

const PanelFoot = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "12px",
    paddingTop: "12px",
    borderTop: "1px solid var(--z-border-subtle)",
  },
});

const PanelState = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    fontSize: "13px",
    color: "var(--z-fg-secondary)",
    "--z-icon-color": "currentColor",
    "&[data-posted]": { "--z-icon-color": "var(--z-status-success, #3BA55D)" },
  },
});

const PreviewKind = styled("span", {
  base: {
    display: "grid",
    placeItems: "center",
    flexShrink: 0,
    width: "24px",
    height: "24px",
    borderRadius: "6px",
    background: "color-mix(in srgb, var(--z-accent) 14%, transparent)",
    "--z-icon-color": "var(--z-accent)",
  },
});

const PreviewRequired = styled("span", {
  base: { color: "var(--z-danger)", fontWeight: 700 },
});

const Preview = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    padding: "16px",
    borderRadius: "var(--z-box-radius)",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
  },
});

const PreviewLabel = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    fontSize: "12px",
    fontWeight: 700,
    color: "var(--z-fg-secondary)",
    "--z-icon-color": "currentColor",
  },
});

const PreviewTitle = styled("strong", {
  base: {
    fontSize: "16px",
    fontWeight: 650,
    color: "var(--z-fg-primary)",
    overflowWrap: "anywhere",
  },
});

const PreviewText = styled("p", {
  base: {
    margin: 0,
    fontSize: "14px",
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
  },
});

const PreviewRules = styled("ul", {
  base: {
    margin: 0,
    paddingInlineStart: "18px",
    fontSize: "13px",
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
  },
});

const PreviewQuestions = styled("ol", {
  base: {
    margin: 0,
    padding: 0,
    listStyle: "none",
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    fontSize: "14px",
    lineHeight: "20px",
    color: "var(--z-fg-primary)",
    overflowWrap: "anywhere",
    "& > li": { display: "flex", alignItems: "center", gap: "8px" },
    "& > li > span[dir]": { minWidth: 0 },
  },
});

const Issues = styled("ul", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    margin: 0,
    padding: 0,
    listStyle: "none",
    fontSize: "13px",
    color: "var(--z-warning, #F0B232)",
    "& li": { display: "flex", alignItems: "center", gap: "6px" },
    "--z-icon-color": "currentColor",
  },
});
