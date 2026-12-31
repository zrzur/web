/**
 * The boxes of the activities, one part of the app that loads with the
 * first of them. A box that a page asked for closes by itself when the
 * activity is over, answers once, and takes no press on its main button in
 * the first moment: a page can make people press quickly, but never on
 * something they have not seen.
 */
import {
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  onMount,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { Channel } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { conversationName } from "@revolt/app/interface/channels/conversationName";
import { canSend } from "@revolt/app/interface/channels/threadAccess";
import { useClient } from "@revolt/client";
import { Avatar } from "@revolt/ui/components/design/Avatar";
import { type DialogProps, Dialog } from "@revolt/ui/components/design/Dialog";
import { TextField } from "@revolt/ui/components/design/TextField";
import { Toggle } from "@revolt/ui/components/design/Toggle";
import { Icon } from "@revolt/ui/icons/Icon";

import { forwardChannels } from "../modal/modals/forwardTargets";

import { RoomCard } from "./MessageCard";
import { Shelf } from "./Shelf";
import { allowedLink } from "./allowedLink";
import { activityApi, answeredBefore, errorType } from "./api";
import { play } from "./flow";
import { Cover, Line, TestMark } from "./parts";
import { madeAnew } from "./pictures";
import { currentTurn, mine, using } from "./store";
import type { ActivityPermission } from "./types";
import type { BoxView } from "./views";
import { permissionName, startProblem } from "./words";

export type BoxProps = {
  view: BoxView;
  reply?: (answer: unknown) => void;
};

/** The boxes a page can bring up by itself */
const ASKED = ["permissions", "sign_in", "link", "picture", "share"];

export function ActivityModal(props: DialogProps & BoxProps) {
  let answered = false;
  const reply = (answer: unknown) => {
    if (answered) return;
    answered = true;
    props.reply?.(answer);
  };
  // closed in any way, without an answer
  createEffect(() => {
    if (!props.show) reply(undefined);
  });
  onCleanup(() => reply(undefined));
  const turn = currentTurn();
  if (props.reply && ASKED.includes(props.view.view))
    onMount(() => {
      const timer = setInterval(() => {
        if (currentTurn() !== turn && props.show) props.onClose();
      }, 200);
      onCleanup(() => clearInterval(timer));
    });
  const box = <V extends BoxView["view"]>(view: V) =>
    props.view.view === view
      ? (props.view as Extract<BoxView, { view: V }>)
      : undefined;
  const common = {
    get show() {
      return props.show;
    },
    onClose: () => props.onClose(),
    reply,
  };
  return (
    <Switch>
      <Match when={box("shelf")}>
        {(v) => <Shelf {...common} channel={v().channel} />}
      </Match>
      <Match when={box("card")}>
        {(v) => (
          <Shelf
            {...common}
            channel={v().channel}
            card={v().card}
            came={v().came}
          />
        )}
      </Match>
      <Match when={box("room")}>
        {(v) => (
          <Dialog
            show={!!props.show}
            onClose={props.onClose}
            title={<Trans>Activities</Trans>}
            actions={[{ text: <Trans>Close</Trans>, variant: "secondary" }]}
          >
            <span data-activity-box="room">
              <RoomCard link={v().link} pressed={props.onClose} />
            </span>
          </Dialog>
        )}
      </Match>
      <Match when={box("start")}>{(v) => <Start {...common} v={v()} />}</Match>
      <Match when={box("permissions")}>
        {(v) => <Permissions {...common} v={v()} />}
      </Match>
      <Match when={box("sign_in")}>
        {(v) => <SignIn {...common} v={v()} />}
      </Match>
      <Match when={box("link")}>
        {(v) => <OpenLink {...common} url={v().url} />}
      </Match>
      <Match when={box("picture")}>
        {(v) => <Picture {...common} name={v().name} />}
      </Match>
      <Match when={box("share")}>{(v) => <Share {...common} v={v()} />}</Match>
      <Match when={box("watch_note")}>
        {(v) => <WatchNote {...common} starts={v().starts} />}
      </Match>
    </Switch>
  );
}

type Common = {
  show?: boolean;
  onClose: () => void;
  reply: (answer: unknown) => void;
};
type View<V extends BoxView["view"]> = Extract<BoxView, { view: V }>;

/** So long after it came up, or the window came back, it takes no press */
const HOLD = 700;
export function createHold() {
  const [held, setHeld] = createSignal(true);
  let timer: ReturnType<typeof setTimeout>;
  const hold = () => {
    clearTimeout(timer);
    setHeld(true);
    timer = setTimeout(() => setHeld(false), HOLD);
  };
  onMount(hold);
  window.addEventListener("focus", hold);
  onCleanup(() => {
    clearTimeout(timer);
    window.removeEventListener("focus", hold);
  });
  return held;
}

// ----------------------------------------------------------- the start card

function Start(props: Common & { v: View<"start"> }) {
  const { t } = useLingui();
  const client = useClient();
  const held = createHold();
  const [on, setOn] = createSignal(
    Object.fromEntries(props.v.asks.map((a) => [a.id, a.on])),
  );
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string>();
  const card = () => props.v.card;
  const me = () => client().user;
  const inChat = () => {
    const type = client().channels.get(props.v.channel)?.type;
    return type === "DirectMessage" || type === "Group";
  };
  let gone = false;
  onCleanup(() => (gone = true));

  async function press() {
    setBusy(true);
    setError(undefined);
    const r = await play(
      props.v.channel,
      card(),
      {
        consents: props.v.asking
          ? props.v.asks.filter((a) => on()[a.id]).map((a) => a.id)
          : undefined,
        join: props.v.join,
        came: props.v.came,
        test: card().test,
      },
      () => gone || !props.show,
    );
    if (gone) return;
    setBusy(false);
    if ("error" in r) setError(startProblem(r.error));
    else props.onClose();
  }

  return (
    <Dialog
      show={!!props.show}
      onClose={props.onClose}
      title={<bdi>{card().name}</bdi>}
      description={
        <By>
          <Trans>by {card().developer}</Trans>
          <Show when={card().test}>
            <TestMark>
              <Trans>Test</Trans>
            </TestMark>
          </Show>
        </By>
      }
      actionsAtEnd
      error={error()}
      actions={[
        { text: <Trans>Cancel</Trans> },
        {
          text: props.v.join
            ? t`Join`
            : t({ context: "activity", message: "Play" }),
          variant: "primary",
          isLoading: busy(),
          isDisabled: held() || busy(),
          onClick: () => {
            void press();
            return false;
          },
        },
      ]}
    >
      <Body data-activity-box="start">
        <Show when={card().test}>
          <p>
            <Trans>This version has not been reviewed yet.</Trans>
          </p>
        </Show>
        <Front>
          <Cover
            kind="app"
            name={card().name}
            file={card().cover}
            icon={card().icon}
            colour={card().colour}
          />
        </Front>
        <Part>
          <h3>
            <Trans>It sees your name and picture</Trans>
          </h3>
          <Me>
            <Avatar
              size={32}
              src={me()?.avatarURL}
              fallback={me()?.displayName}
            />
            <Line>{me()?.displayName}</Line>
          </Me>
          <Small>
            <Show
              when={inChat()}
              fallback={
                <Trans>
                  It always learns which room and server it runs in, as numbers,
                  not names.
                </Trans>
              }
            >
              <Trans>
                It does not learn which chat it runs in, only a number made for
                it.
              </Trans>
            </Show>
          </Small>
        </Part>
        <Show when={props.v.asking && props.v.asks.length}>
          <Part>
            <h3>
              <Trans>It also asks for</Trans>
            </h3>
            <Asks
              asks={props.v.asks.map((a) => ({
                id: a.id,
                reason:
                  card().permissions?.find((p) => p.id === a.id)?.reason ?? "",
              }))}
              on={on()}
              set={(id, v) => setOn({ ...on(), [id]: v })}
            />
          </Part>
        </Show>
        <Small>
          <Trans>
            It runs on the developer's server and is not part of Zrzur. What you
            do in it is not end-to-end encrypted.
          </Trans>{" "}
          <Trans>Zrzur never asks for your password in an activity.</Trans>
        </Small>
        <Show when={card().terms_of_service_url || card().privacy_policy_url}>
          <Links>
            <OutLink to={card().terms_of_service_url} word={t`Terms`} />
            <OutLink to={card().privacy_policy_url} word={t`Privacy`} />
          </Links>
        </Show>
      </Body>
    </Dialog>
  );
}

function OutLink(props: { to?: string; word: string }) {
  return (
    <Show when={allowedLink(props.to ?? "", [])}>
      {(url) => (
        <a href={url().href} target="_blank" rel="noopener noreferrer">
          {props.word}
        </a>
      )}
    </Show>
  );
}

/** What it asks for, each with the developer's own reason; words first */
function Asks(props: {
  asks: { id: ActivityPermission; reason: string }[];
  on: Partial<Record<ActivityPermission, boolean>>;
  set: (id: ActivityPermission, on: boolean) => void;
}) {
  return (
    <List>
      <For each={props.asks}>
        {(a) => (
          <Row>
            <Words>
              <span id={`activity-ask-${a.id}`}>{permissionName(a.id)}</span>
              <Show when={a.reason}>
                <small>
                  <bdi>“{a.reason}”</bdi>
                </small>
              </Show>
            </Words>
            <Toggle
              checked={!!props.on[a.id]}
              aria-labelledby={`activity-ask-${a.id}`}
              onChange={(v) => props.set(a.id, v)}
            />
          </Row>
        )}
      </For>
    </List>
  );
}

// ------------------------------------------------------ asked by the page

function Permissions(props: Common & { v: View<"permissions"> }) {
  const { t } = useLingui();
  const held = createHold();
  const [asks, setAsks] =
    createSignal<{ id: ActivityPermission; reason: string }[]>();
  const [before, setBefore] = createSignal<ActivityPermission[]>([]);
  const [on, setOn] = createSignal<
    Partial<Record<ActivityPermission, boolean>>
  >({});
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string>();
  const app = () => mine()?.app;

  onMount(async () => {
    const by = using();
    if (!by) return props.onClose();
    try {
      const api = activityApi(by.client);
      const card = await api.card(props.v.app);
      const all = await api.allowed();
      const allowed =
        answeredBefore(all, card, !!app()?.test && !card.test)?.allowed ?? [];
      setBefore(allowed);
      // only what the developer registered, with the reason given there
      const open = (card.permissions ?? []).filter(
        (p) => props.v.permissions.includes(p.id) && !allowed.includes(p.id),
      );
      if (!open.length) {
        props.reply(allowed);
        props.onClose();
      } else setAsks(open);
    } catch {
      setError(t`Something went wrong.`);
    }
  });

  async function save() {
    const by = using();
    if (!by) return;
    setBusy(true);
    try {
      const r = await activityApi(by.client).start(
        props.v.channel,
        props.v.app,
        {
          platform: "web",
          join: props.v.session,
          consents: [
            ...before(),
            ...(asks() ?? []).filter((a) => on()[a.id]).map((a) => a.id),
          ],
          test: app()?.test || undefined,
        },
      );
      if (r.result !== "opened") throw new Error();
      props.reply(r.allowed ?? []);
      props.onClose();
    } catch (e) {
      setError(startProblem(errorType(e)));
      setBusy(false);
    }
  }

  return (
    <Dialog
      show={!!props.show}
      onClose={props.onClose}
      title={<bdi>{app()?.name}</bdi>}
      description={<Trans>It also asks for</Trans>}
      error={error()}
      actions={[
        { text: <Trans>Cancel</Trans> },
        {
          text: <Trans>Save</Trans>,
          variant: "primary",
          isLoading: busy(),
          isDisabled: held() || busy() || !asks(),
          onClick: () => {
            void save();
            return false;
          },
        },
      ]}
    >
      <div data-activity-box="permissions">
        <Asks
          asks={asks() ?? []}
          on={on()}
          set={(id, v) => setOn({ ...on(), [id]: v })}
        />
      </div>
    </Dialog>
  );
}

function SignIn(props: Common & { v: View<"sign_in"> }) {
  const { t } = useLingui();
  const client = useClient();
  const held = createHold();
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string>();
  const app = () => mine()?.app;
  const me = () => client().user;
  const gets = (scope: string) =>
    scope === "identify"
      ? t`Your name, username and picture, and the number of your account`
      : scope === "servers.read"
        ? t`The list of your servers, and which of them you own or manage`
        : undefined;
  // a scope this app has no words for is never agreed to
  const known = () => props.v.scopes.every((s) => gets(s));

  async function agree() {
    const by = using();
    if (!by) return;
    setBusy(true);
    try {
      const r = await activityApi(by.client).authorize(
        props.v.channel,
        props.v.app,
        {
          session: props.v.session,
          scopes: props.v.scopes,
          code_challenge: props.v.challenge ?? undefined,
          approve: true,
        },
      );
      if (r.result !== "code") throw new Error();
      props.reply(r.code);
      props.onClose();
    } catch {
      setError(t`Something went wrong.`);
      setBusy(false);
    }
  }

  return (
    <Dialog
      show={!!props.show}
      onClose={props.onClose}
      title={<Trans>{app()?.name ?? ""} wants to use your Zrzur account</Trans>}
      description={<Trans>Signed in as {me()?.username ?? ""}</Trans>}
      error={error()}
      actions={[
        { text: <Trans>Cancel</Trans> },
        {
          text: <Trans>Sign in</Trans>,
          variant: "primary",
          isLoading: busy(),
          isDisabled: held() || busy() || !known(),
          onClick: () => {
            void agree();
            return false;
          },
        },
      ]}
    >
      <Body data-activity-box="sign-in">
        <Part>
          <h3>
            <Trans>This lets the developer see:</Trans>
          </h3>
          <ul>
            <For each={props.v.scopes}>{(s) => <li>{gets(s)}</li>}</For>
          </ul>
        </Part>
        <Part>
          <h3>
            <Trans>The developer never gets:</Trans>
          </h3>
          <ul>
            <li>
              <Trans>Your password, your e-mail address or your messages</Trans>
            </li>
          </ul>
        </Part>
        <Small>
          <Trans>
            You can take this back at any time in Settings, Connected apps.
          </Trans>
        </Small>
      </Body>
    </Dialog>
  );
}

function OpenLink(props: Common & { url: string }) {
  const client = useClient();
  const held = createHold();
  let pressed = false;
  const url = createMemo(() => {
    const f = client().configuration?.features;
    return allowedLink(props.url, [
      location.origin,
      f?.autumn.url,
      f?.january.url,
      client().api.baseURL,
    ]);
  });
  onMount(() => !url() && props.onClose());
  return (
    <Dialog
      show={!!props.show && !!url()}
      onClose={props.onClose}
      title={<Trans>Open this address in your browser?</Trans>}
      actions={[
        { text: <Trans>Cancel</Trans> },
        {
          text: <Trans>Continue</Trans>,
          variant: "primary",
          isDisabled: held(),
          onClick: () => {
            // the box takes a moment to close: a second press opens nothing
            if (pressed) return;
            pressed = true;
            window.open(url()!, "_blank", "noopener,noreferrer");
            props.reply(true);
          },
        },
      ]}
    >
      <Address data-activity-box="link" dir="ltr">
        <strong>{url()?.hostname}</strong>
        <span>{url()?.href}</span>
      </Address>
    </Dialog>
  );
}

function Picture(props: Common & { name: string }) {
  const held = createHold();
  const [busy, setBusy] = createSignal(false);
  const [wrong, setWrong] = createSignal(false);
  let input!: HTMLInputElement;
  async function chosen() {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    setBusy(true);
    setWrong(false);
    const picture =
      file.size <= 16 << 20
        ? await madeAnew(new Uint8Array(await file.arrayBuffer()))
        : undefined;
    setBusy(false);
    if (!picture) return void setWrong(true);
    props.reply(picture);
    props.onClose();
  }
  return (
    <Dialog
      show={!!props.show}
      onClose={props.onClose}
      title={<Trans>Choose a picture for {props.name}?</Trans>}
      error={
        wrong() ? (
          <Trans>
            This file doesn't work. Use a PNG, JPEG, WebP or GIF up to 16 MB.
          </Trans>
        ) : undefined
      }
      actions={[
        { text: <Trans>Cancel</Trans> },
        {
          text: <Trans>Choose a picture</Trans>,
          variant: "primary",
          isLoading: busy(),
          isDisabled: held() || busy(),
          onClick: () => {
            input.click();
            return false;
          },
        },
      ]}
    >
      <div data-activity-box="picture">
        <Trans>The activity and everybody in it can see this picture.</Trans>
        <input
          ref={input}
          type="file"
          hidden
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={() => void chosen()}
        />
      </div>
    </Dialog>
  );
}

/** Who gets it is the person's choice, and never told to the page */
function Share(props: Common & { v: View<"share"> }) {
  const { t } = useLingui();
  const client = useClient();
  const held = createHold();
  const [query, setQuery] = createSignal("");
  const [to, setTo] = createSignal<string>();
  const [busy, setBusy] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  const name = (c: Channel) =>
    c.type === "SavedMessages" ? t`Saved notes` : (conversationName(c) ?? "");
  const targets = createMemo(() =>
    forwardChannels(
      client().channels.toList(),
      (c) => ({
        id: c.id,
        type: c.type,
        displayName: name(c),
        server: c.server
          ? { name: c.server.name, mature: c.server.mature }
          : undefined,
        active: c.active,
        isForum: c.isForum,
        mature: c.mature,
        updatedAt: c.updatedAt,
        canSend: canSend(c),
      }),
      query(),
      false,
    ),
  );
  const text = () =>
    [props.v.words?.trim(), props.v.link].filter(Boolean).join("\n");

  async function send() {
    const channel = client().channels.get(to() ?? "");
    if (!channel) return;
    setBusy(true);
    setFailed(false);
    try {
      let attachments: string[] | undefined;
      if (props.v.picture) {
        const blob = await (await fetch(props.v.picture)).blob();
        const kind = blob.type === "image/png" ? "png" : "jpg";
        attachments = [
          await client().uploadFile(
            "attachments",
            new File([blob], `picture.${kind}`, { type: blob.type }),
          ),
        ];
      }
      await channel.sendMessage({
        content: text() || undefined,
        attachments,
      } as never);
      props.reply(true);
      props.onClose();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <Dialog
      show={!!props.show}
      onClose={props.onClose}
      title={
        props.v.what === "picture"
          ? t`Share this picture`
          : t`Invite to the activity`
      }
      error={failed() ? <Trans>That didn't work. Try again.</Trans> : undefined}
      actions={[
        { text: <Trans>Cancel</Trans> },
        {
          text: <Trans>Send</Trans>,
          variant: "primary",
          isLoading: busy(),
          isDisabled: held() || busy() || !to() || !(text() || props.v.picture),
          onClick: () => {
            void send();
            return false;
          },
        },
      ]}
    >
      <Body data-activity-box="share">
        <TextField
          variant="filled"
          label={t`Search`}
          value={query()}
          onInput={(e) => setQuery(e.currentTarget.value)}
        />
        <Targets role="listbox" aria-label={t`Send to`}>
          <For each={targets()}>
            {(c) => (
              <Target
                type="button"
                role="option"
                aria-selected={to() === c.id}
                onClick={() => setTo(c.id)}
              >
                <Show
                  when={c.type === "TextChannel"}
                  fallback={
                    <Avatar
                      size={32}
                      src={
                        c.type === "DirectMessage"
                          ? c.recipient?.avatarURL
                          : c.iconURL
                      }
                      fallback={name(c)}
                    />
                  }
                >
                  <Hash>
                    <Icon name="hash" size={20} />
                  </Hash>
                </Show>
                <Line>{name(c)}</Line>
                <Show when={c.server}>
                  <Line look="quiet">{c.server!.name}</Line>
                </Show>
              </Target>
            )}
          </For>
        </Targets>
        <Show when={props.v.words && props.v.by}>
          <Part>
            <Small>
              <Trans>Text from {props.v.by}</Trans>
            </Small>
            <Quoted>{props.v.words}</Quoted>
          </Part>
        </Show>
        <Show when={props.v.picture}>
          <Shown src={props.v.picture} alt="" />
        </Show>
      </Body>
    </Dialog>
  );
}

function WatchNote(props: Common & { starts: boolean }) {
  const { t } = useLingui();
  return (
    <Dialog
      show={!!props.show}
      onClose={props.onClose}
      title={<Trans>Watch together</Trans>}
      actions={[
        { text: <Trans>Cancel</Trans> },
        {
          text: props.starts ? t`Start` : t`Join`,
          variant: "primary",
          onClick: () => props.reply(true),
        },
      ]}
    >
      <span data-activity-box="watch-note">
        <Trans>
          One video at the same moment for everyone in it. YouTube sees your
          internet address, as on its own site. Not end-to-end encrypted.
        </Trans>
      </span>
    </Dialog>
  );
}

/** In a low window the facts come first, and the picture not at all */
const Front = styled("div", {
  base: {
    flexShrink: 0,
    "@media (max-height: 859px)": {
      "& > *": { aspectRatio: "auto", height: "168px" },
    },
    "@media (max-height: 639px)": { display: "none" },
  },
});
const Body = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "20px",
    minWidth: 0,
    fontSize: "14px",
    lineHeight: "20px",
    "& p": { margin: 0 },
  },
});
const By = styled("span", {
  base: { display: "inline-flex", alignItems: "center", gap: "12px" },
});
const Part = styled("section", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    "& h3": {
      margin: 0,
      fontSize: "16px",
      fontWeight: 600,
      color: "var(--z-fg-primary)",
    },
    "& ul": {
      margin: 0,
      paddingInlineStart: "20px",
      listStyle: "disc",
    },
  },
});
const Small = styled("div", {
  base: {
    fontSize: "13px",
    lineHeight: "18px",
    color: "var(--z-fg-secondary)",
  },
});
const Me = styled("div", {
  base: { display: "flex", alignItems: "center", gap: "10px", minWidth: 0 },
});
const Links = styled("div", {
  base: {
    display: "flex",
    gap: "16px",
    fontSize: "13px",
    "& a": { color: "var(--z-accent-text)" },
  },
});
const List = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    border: "1px solid var(--z-border-subtle)",
    borderRadius: "12px",
    "&:empty": { display: "none" },
    "& > * + *": { borderBlockStart: "1px solid var(--z-border-subtle)" },
  },
});
const Row = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "16px",
    padding: "12px",
  },
});
const Words = styled("div", {
  base: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    color: "var(--z-fg-primary)",
    overflowWrap: "anywhere",
    "& small": { fontSize: "13px", color: "var(--z-fg-secondary)" },
  },
});
const Address = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    padding: "12px 14px",
    border: "1px solid var(--z-border-subtle)",
    borderRadius: "12px",
    background: "var(--z-bg-raised)",
    overflowWrap: "anywhere",
    maxHeight: "200px",
    overflowY: "auto",
    "& strong": { fontSize: "15px", color: "var(--z-fg-primary)" },
    "& span": { fontSize: "13px", color: "var(--z-fg-secondary)" },
  },
});
const Targets = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    height: "240px",
    overflowY: "auto",
  },
});
const Target = styled("button", {
  base: {
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    gap: "10px",
    minHeight: "44px",
    paddingInline: "8px",
    border: "1px solid transparent",
    borderRadius: "10px",
    background: "transparent",
    color: "var(--z-fg-primary)",
    font: "inherit",
    textAlign: "start",
    cursor: "pointer",
    _hover: { background: "var(--z-nav-hover)" },
    _focusVisible: { outline: "2px solid var(--z-focus)" },
    "&[aria-selected='true']": { borderColor: "var(--z-accent)" },
  },
});
const Hash = styled("span", {
  base: { width: "32px", display: "grid", placeItems: "center" },
});
const Quoted = styled("div", {
  base: {
    padding: "10px 12px",
    border: "1px solid var(--z-border-subtle)",
    borderRadius: "12px",
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
    maxHeight: "120px",
    overflowY: "auto",
  },
});
const Shown = styled("img", {
  base: {
    width: "100%",
    maxHeight: "200px",
    objectFit: "contain",
    borderRadius: "10px",
  },
});
