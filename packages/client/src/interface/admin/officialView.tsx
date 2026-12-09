import { For, Show, createEffect, createSignal, on } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { Icon } from "@revolt/ui/icons/Icon";

import {
  type SectionProps,
  ActionButton,
  Buttons,
  Loaded,
  Muted,
  Rows,
  Stack,
  Status,
  can,
  fileUrl,
  useActions,
  useLoad,
  useStaff,
} from "./kit";
import { Ago, Avatar, Box, Columns, CopyId, Facts, Page, PicturePick } from "./page";
import { Field } from "./parts";
import { PersonPicker } from "./serverParts";
import type { OfficialAccount, OfficialRequest, UserRow } from "./staffApi";

/*
 * Official accounts (owner, 2026-12-03): the accounts Zrzur speaks with.
 * Their names, pictures and text are kept here; new ones are made here;
 * a message goes out from one of them to one person or to everyone. The
 * official mark itself needs two people: one proposes, another confirms.
 */

export function OfficialSection(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const actions = useActions(props);
  const [data, reload] = useLoad(props, () => true, () => staff.official());
  const openId = () => props.path?.[0];
  const open = () => data.latest?.accounts.find((a) => a.id === openId());
  const pending = () =>
    (data.latest?.requests ?? []).filter((r) => r.status === "Pending");

  // making a new one, or proposing the mark for an existing account
  const [newName, setNewName] = createSignal("");
  const [newDisplay, setNewDisplay] = createSignal("");
  const [person, setPerson] = createSignal<UserRow>();
  const usernameOk = () => /^[\p{L}\p{N}_.-]{2,32}$/u.test(newName().trim());

  function create() {
    setNewName("");
    setNewDisplay("");
    actions.ask({
      title: t`Create an official account`,
      summary: t`A new account that speaks for Zrzur. It has no password and no email, so nobody can sign in to it; the team writes as it from here.`,
      reason: true,
      fields: () => (
        <>
          <Field>
            <span>
              <Trans>Username</Trans>
            </span>
            <input
              dir="ltr"
              data-testid="admin-official-username"
              maxLength={32}
              value={newName()}
              onInput={(e) => setNewName(e.currentTarget.value)}
            />
            <small>
              <Trans>2 to 32 letters, numbers, dots, dashes or underscores.</Trans>
            </small>
          </Field>
          <Field>
            <span>
              <Trans>Display name</Trans>
            </span>
            <input
              dir="auto"
              data-testid="admin-official-display"
              maxLength={32}
              value={newDisplay()}
              onInput={(e) => setNewDisplay(e.currentTarget.value)}
            />
          </Field>
        </>
      ),
      fieldsReady: () => usernameOk() && !!newDisplay().trim(),
      run: (reason) =>
        staff.createOfficial(reason, newName().trim(), newDisplay().trim()),
      done: reload,
    });
  }

  function propose() {
    setPerson(undefined);
    actions.ask({
      title: t`Give the official mark`,
      summary: t`Propose the mark for an existing account. It is given only when a second team member confirms.`,
      reason: true,
      fields: () => (
        <Field as="div">
          <span>
            <Trans>The account</Trans>
          </span>
          <PersonPicker
            api={props.api}
            onEnded={props.onEnded}
            picked={person()}
            onPick={setPerson}
            testid="admin-official-person"
          />
        </Field>
      ),
      fieldsReady: () => !!person() && !person()!.official,
      run: (reason) => staff.proposeOfficial(person()!.id, true, reason),
      done: reload,
    });
  }

  function decide(request: OfficialRequest, yes: boolean) {
    const name = request.username ?? request.user_id;
    actions.ask({
      title: yes ? t`Confirm the proposal` : t`Refuse the proposal`,
      summary: request.grant
        ? t`Official mark for ${name}, proposed by ${request.requested_by_name ?? request.requested_by}: ${request.reason}`
        : t`Remove the official mark of ${name}, proposed by ${request.requested_by_name ?? request.requested_by}: ${request.reason}`,
      reason: yes ? undefined : true,
      run: (reason) =>
        yes
          ? staff.confirmOfficial(request.id)
          : staff.refuseOfficial(request.id, reason),
      done: reload,
    });
  }

  return (
    <Stack data-testid="admin-official">
      <actions.Done />
      <Show when={!openId()}>
        <Toolbar>
          <Muted>
            <Trans>
              The accounts Zrzur speaks with. Open one to change its profile or
              send a message from it.
            </Trans>
          </Muted>
          <Buttons>
            <ActionButton testid="admin-official-propose" onClick={propose}>
              <Trans>Give the mark to an account</Trans>
            </ActionButton>
            <Show when={props.owner}>
              <ActionButton testid="admin-official-create" onClick={create}>
                <Icon name="plus" size={16} />
                <Trans>Create an official account</Trans>
              </ActionButton>
            </Show>
          </Buttons>
        </Toolbar>
        <Show when={pending().length}>
          <Box title={t`Waiting for a second person`} tone="warn">
            <Rows data-testid="admin-official-requests">
              <For each={pending()}>
                {(r) => (
                  <li>
                    <div>
                      <span class="grow">
                        <strong>
                          {r.grant ? t`Give the mark` : t`Remove the mark`}:{" "}
                          <bdi>{r.username ?? r.user_id}</bdi>
                        </strong>
                        <br />
                        <small>
                          <Trans>
                            Proposed by{" "}
                            <bdi>{r.requested_by_name ?? r.requested_by}</bdi>{" "}
                            <Ago ms={r.created_at} />: {r.reason}
                          </Trans>
                        </small>
                      </span>
                      <ActionButton onClick={() => decide(r, true)}>
                        <Trans>Confirm</Trans>
                      </ActionButton>
                      <ActionButton danger onClick={() => decide(r, false)}>
                        <Trans>Refuse</Trans>
                      </ActionButton>
                    </div>
                  </li>
                )}
              </For>
            </Rows>
          </Box>
        </Show>
        <Loaded data={data}>
          {(d) => (
            <Grid>
              <For each={d.accounts}>
                {(a) => (
                  <AccountCard
                    type="button"
                    data-testid="admin-official-card"
                    onClick={() => props.go?.(`official/${a.id}`)}
                  >
                    <div
                      class="banner"
                      style={
                        fileUrl(props, "backgrounds", a.banner)
                          ? { "background-image": `url("${fileUrl(props, "backgrounds", a.banner)}")` }
                          : undefined
                      }
                    />
                    <div class="body">
                      <Avatar
                        size={56}
                        name={a.display_name ?? a.username}
                        src={fileUrl(props, "avatars", a.avatar)}
                      />
                      <strong>
                        <bdi>{a.display_name ?? a.username}</bdi>
                        <Icon name="seal-check" size={16} />
                      </strong>
                      <small>
                        <bdi>
                          @{a.username}#{a.discriminator}
                        </bdi>
                      </small>
                      <Show when={a.bio}>
                        <p dir="auto">{a.bio}</p>
                      </Show>
                      <span class="tags">
                        <Show when={a.seeded}>
                          <Status tone="info">
                            <Trans>Kept by Zrzur</Trans>
                          </Status>
                        </Show>
                        <Show when={a.bot}>
                          <Status>
                            <Trans>Bot</Trans>
                          </Status>
                        </Show>
                      </span>
                    </div>
                  </AccountCard>
                )}
              </For>
            </Grid>
          )}
        </Loaded>
      </Show>
      <Show when={openId()}>
        <Show
          when={open()}
          fallback={
            <Show when={data.latest}>
              <Muted>
                <Trans>This is not an official account.</Trans>
              </Muted>
            </Show>
          }
        >
          {(a) => (
            <OfficialPage
              {...props}
              account={a()}
              ask={actions.ask}
              reload={reload}
            />
          )}
        </Show>
      </Show>
      <actions.Dialog />
    </Stack>
  );
}

function OfficialPage(
  props: SectionProps & {
    account: OfficialAccount;
    ask: ReturnType<typeof useActions>["ask"];
    reload: () => void;
  },
) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const a = () => props.account;
  const [name, setName] = createSignal<string>();
  const [bio, setBio] = createSignal<string>();
  const [avatar, setAvatar] = createSignal<File>();
  const [banner, setBanner] = createSignal<File>();
  const [toEveryone, setToEveryone] = createSignal(false);
  const [person, setPerson] = createSignal<UserRow>();
  const [text, setText] = createSignal("");
  createEffect(
    on(
      () => a().id,
      () => {
        setName(undefined);
        setBio(undefined);
        setAvatar(undefined);
        setBanner(undefined);
        setText("");
        setPerson(undefined);
      },
      { defer: true },
    ),
  );

  const changed = () => {
    const edit: { display_name?: string; profile_text?: string } = {};
    if (name() !== undefined && name()!.trim() !== (a().display_name ?? ""))
      edit.display_name = name()!.trim();
    if (bio() !== undefined && bio()!.trim() !== (a().bio ?? ""))
      edit.profile_text = bio()!.trim();
    return edit;
  };
  const anyChange = () =>
    Object.keys(changed()).length > 0 || !!avatar() || !!banner();

  function save() {
    const edit = changed();
    const pictures = { avatar: avatar(), banner: banner() };
    props.ask({
      title: t`Change an official account`,
      summary: t`@${a().username}: the profile everyone sees changes`,
      reason: true,
      run: async (reason) => {
        const files: { avatar?: string; banner?: string } = {};
        if (pictures.avatar && props.upload)
          files.avatar = await props.upload("avatars", pictures.avatar);
        if (pictures.banner && props.upload)
          files.banner = await props.upload("backgrounds", pictures.banner);
        return staff.editUser(a().user_id, reason, { ...edit, ...files });
      },
      done: () => {
        setName(undefined);
        setBio(undefined);
        setAvatar(undefined);
        setBanner(undefined);
        props.reload();
      },
    });
  }

  function send() {
    const content = text().trim();
    const target = toEveryone() ? "everyone" : `user:${person()!.id}`;
    const whom = toEveryone()
      ? t`everyone on Zrzur`
      : `@${person()!.username}`;
    props.ask({
      title: t`Send an official message`,
      summary: t`From @${a().username} to ${whom}: ${content}`,
      reason: true,
      run: (reason) => staff.sendOfficial(a().id, reason, target, content),
      done: () => {
        setText("");
        setPerson(undefined);
      },
    });
  }

  function removeMark() {
    props.ask({
      title: t`Remove the official mark`,
      summary: t`Propose taking the mark from @${a().username}. It is removed only when a second team member confirms.`,
      reason: true,
      run: (reason) => staff.proposeOfficial(a().user_id, false, reason),
      done: props.reload,
    });
  }

  return (
    <Page
      back={{ label: t`Official accounts`, onClick: () => props.go?.("official") }}
      picture={
        <Avatar
          size={56}
          name={a().display_name ?? a().username}
          src={fileUrl(props, "avatars", a().avatar)}
        />
      }
      title={<bdi>{a().display_name ?? a().username}</bdi>}
      subtitle={
        <>
          <bdi>
            @{a().username}#{a().discriminator}
          </bdi>
          <CopyId id={a().user_id} />
        </>
      }
      testid="admin-official-page"
    >
      <Columns>
        <div>
          <Box title={t`Send a message`} testid="admin-official-send">
            <Choice role="radiogroup">
              <button
                type="button"
                role="radio"
                aria-checked={!toEveryone()}
                onClick={() => setToEveryone(false)}
              >
                <Icon name="user" size={16} />
                <Trans>One person</Trans>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={toEveryone()}
                data-testid="admin-official-everyone"
                onClick={() => setToEveryone(true)}
              >
                <Icon name="users-three" size={16} />
                <Trans>Everyone</Trans>
              </button>
            </Choice>
            <Show when={!toEveryone()}>
              <PersonPicker
                api={props.api}
                onEnded={props.onEnded}
                picked={person()}
                onPick={setPerson}
                testid="admin-official-to"
              />
            </Show>
            <Show when={toEveryone()}>
              {/* the server sends to everyone only as an announcement */}
              <Muted>
                <Trans>
                  A message to everyone goes out as an announcement, in every
                  language, from the Announcements page.
                </Trans>
              </Muted>
              <Buttons>
                <ActionButton
                  primary
                  testid="admin-official-to-announcements"
                  onClick={() => props.go?.("announcements")}
                >
                  <Trans>Write an announcement</Trans>
                </ActionButton>
              </Buttons>
            </Show>
            <Field>
              <span>
                <Trans>Message</Trans>
              </span>
              <textarea
                dir="auto"
                rows={5}
                maxLength={2000}
                data-testid="admin-official-text"
                value={text()}
                onInput={(e) => setText(e.currentTarget.value)}
              />
              <small>{text().length} / 2000</small>
            </Field>
            <Show when={text().trim()}>
              <Preview aria-label={t`Preview`}>
                <Avatar
                  size={40}
                  name={a().display_name ?? a().username}
                  src={fileUrl(props, "avatars", a().avatar)}
                />
                <div>
                  <strong>
                    <bdi>{a().display_name ?? a().username}</bdi>
                    <Icon name="seal-check" size={14} />
                  </strong>
                  <p dir="auto">{text()}</p>
                </div>
              </Preview>
            </Show>
            <Buttons>
              <ActionButton
                testid="admin-official-send-go"
                disabled={!text().trim() || toEveryone() || !person()}
                onClick={send}
              >
                <Icon name="paper-plane-tilt" size={16} />
                <Trans>Send</Trans>
              </ActionButton>
            </Buttons>
          </Box>
          <Show when={props.owner}>
            <Box title={t`Profile`} testid="admin-official-profile">
              <Field>
                <span>
                  <Trans>Display name</Trans>
                </span>
                <input
                  dir="auto"
                  maxLength={32}
                  data-testid="admin-official-name"
                  value={name() ?? a().display_name ?? ""}
                  onInput={(e) => setName(e.currentTarget.value)}
                />
              </Field>
              <Field>
                <span>
                  <Trans>About</Trans>
                </span>
                <textarea
                  dir="auto"
                  rows={4}
                  maxLength={2000}
                  value={bio() ?? a().bio ?? ""}
                  onInput={(e) => setBio(e.currentTarget.value)}
                />
              </Field>
              <PicturePick
                label={t`Profile picture`}
                current={fileUrl(props, "avatars", a().avatar)}
                file={avatar()}
                onPick={setAvatar}
              />
              <PicturePick
                label={t`Profile banner`}
                shape="wide"
                current={fileUrl(props, "backgrounds", a().banner)}
                file={banner()}
                onPick={setBanner}
              />
              <Buttons>
                <ActionButton
                  testid="admin-official-save"
                  disabled={!anyChange()}
                  onClick={save}
                >
                  <Trans>Save the profile</Trans>
                </ActionButton>
              </Buttons>
            </Box>
          </Show>
        </div>
        <div>
          <Box title={t`The account`}>
            <Facts
              rows={[
                [t`Username`, <bdi>@{a().username}#{a().discriminator}</bdi>],
                [t`Kind`, a().bot ? t`Bot` : t`Account`],
                [
                  t`The mark`,
                  a().seeded ? t`Kept by Zrzur, can't be removed` : t`Given by the team`,
                ],
              ]}
            />
            <Show when={!a().seeded && can(props, "platform.official.manage")}>
              <Buttons>
                <ActionButton danger onClick={removeMark}>
                  <Trans>Remove the official mark</Trans>
                </ActionButton>
              </Buttons>
            </Show>
          </Box>
        </div>
      </Columns>
    </Page>
  );
}

const Toolbar = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "12px",
  },
});

const Grid = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
    gap: "12px",
  },
});

const AccountCard = styled("button", {
  base: {
    display: "flex",
    flexDirection: "column",
    padding: 0,
    borderRadius: "14px",
    overflow: "hidden",
    background: "var(--z-card-bg)",
    border: "1px solid var(--z-border-subtle)",
    color: "var(--z-fg-primary)",
    textAlign: "start",
    font: "inherit",
    cursor: "pointer",
    transition: "border-color 120ms",
    _hover: { borderColor: "var(--z-fg-muted)" },
    "& .banner": {
      height: "72px",
      background: "linear-gradient(135deg, #7C5A10, #E8B931)",
      backgroundSize: "cover",
      backgroundPosition: "center",
    },
    "& .body": {
      display: "flex",
      flexDirection: "column",
      gap: "4px",
      padding: "0 14px 14px",
      marginTop: "-28px",
      "& > span:first-child": { border: "3px solid var(--z-card-bg)", borderRadius: "50%" },
    },
    "& strong": {
      display: "flex",
      alignItems: "center",
      gap: "6px",
      marginTop: "6px",
      fontSize: "15px",
      "--z-icon-color": "#E8B931",
    },
    "& small": { color: "var(--z-fg-muted)", fontSize: "12px" },
    "& p": {
      margin: "4px 0 0",
      fontSize: "13px",
      color: "var(--z-fg-secondary)",
      lineClamp: 2,
      unicodeBidi: "plaintext",
      // a value in another script stays on the page's side
      textAlign: "left",
      "&:dir(rtl)": { textAlign: "right" },
    },
    "& .tags": { display: "flex", gap: "6px", marginTop: "6px" },
  },
});

const Choice = styled("div", {
  base: {
    display: "inline-flex",
    gap: "4px",
    padding: "4px",
    borderRadius: "10px",
    background: "var(--z-bg-raised)",
    alignSelf: "flex-start",
    "& button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      padding: "6px 12px",
      borderRadius: "8px",
      border: "none",
      background: "transparent",
      color: "var(--z-fg-secondary)",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 600,
      cursor: "pointer",
    },
    "& button[aria-checked=true]": {
      background: "var(--z-card-bg)",
      color: "var(--z-fg-primary)",
    },
  },
});

const Preview = styled("div", {
  base: {
    display: "flex",
    gap: "12px",
    padding: "12px",
    borderRadius: "12px",
    background: "var(--z-bg-raised)",
    "& strong": {
      display: "flex",
      alignItems: "center",
      gap: "6px",
      fontSize: "14px",
      "--z-icon-color": "#E8B931",
    },
    "& p": {
      margin: "4px 0 0",
      whiteSpace: "pre-wrap",
      unicodeBidi: "plaintext",
      // a value in another script stays on the page's side
      textAlign: "left",
      "&:dir(rtl)": { textAlign: "right" },
      overflowWrap: "anywhere",
      fontSize: "14px",
    },
  },
});
