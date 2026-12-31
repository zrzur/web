import {
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createResource,
  createSignal,
  on,
  onCleanup,
  onMount,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient, useClientLifecycle } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { useLocation, useNavigate } from "@revolt/routing";
import { Avatar, ReportButton } from "@revolt/ui";
import { BadgeMark } from "@revolt/ui/components/features/profiles/badges/BadgeMark";
import { Icon } from "@revolt/ui/icons/Icon";

import { ListingAbout } from "./About";
import { discoverApi } from "./api";
import { ListingArt } from "./Art";
import {
  CountLabel,
  Listing,
  MarkPill,
  fromServer,
  listingBadge,
  useFileUrl,
} from "./Cards";
import { useDiscoverLabels } from "./categories";
import { isPaidListing } from "./marks";
import { useOpenInApp } from "./OpenInApp";
import { appUrl, discoverUrl, publicReportUrl } from "./sites";

type JoinState = "idle" | "busy" | "requested" | "closed";

/**
 * A listed server's own page: discover.zrzur.com/<custom link or id> on
 * the public site, /discover/<link or id> in the app. Everything a visitor
 * needs to decide, and one way in. Joining keeps the server's access mode:
 * open servers let people in, "by request" records a request, locked ones
 * refuse.
 */
export function ServerPage(props: {
  slug: string;
  /** the public site (no chat around it) */
  site: boolean;
  /** "" on the site, "/discover" in the app */
  base: string;
  /** opened by keyboard from a card, which is gone now: the heading takes over */
  takeFocus?: boolean;
}) {
  const { t, i18n } = useLingui();
  const client = useClient();
  const { isLoggedIn } = useClientLifecycle();
  const navigate = useNavigate();
  const location = useLocation();
  const { openModal, showError } = useModals();
  const labels = useDiscoverLabels();
  const fileUrl = useFileUrl();
  const inApp = useOpenInApp();
  /** Big numbers, in the digits the rest of the app uses */
  const number = (value: number) =>
    new Intl.NumberFormat(i18n().locale || "en", {
      numberingSystem: "latn",
    }).format(value);

  const [server, { refetch }] = createResource(
    () => props.slug,
    async (slug) => {
      try {
        return fromServer(await discoverApi.server(client(), slug));
      } catch (error) {
        // a server that left Discover (or never was on it) is not an error
        if (String(error).includes("NotFound")) return null;
        throw error;
      }
    },
  );

  // The site's server sent this page as plain HTML for search engines,
  // lying over the app while it loads: gone once the page (or its failure)
  // is on screen, or when the visitor moves on
  const dropPlainPage = () =>
    document.getElementById("server-static")?.remove();
  createEffect(() => {
    if (server.state === "ready" || server.state === "errored") dropPlainPage();
  });
  onCleanup(dropPlainPage);

  const [similar] = createResource(
    () => (server()?.category ? server()! : undefined),
    async (current: Listing) =>
      (
        await discoverApi.servers(client(), {
          category: current.category,
          limit: 8,
        })
      )
        .map(fromServer)
        // a paid place could not say so inside these links: left out
        .filter((item) => item.id !== current.id && !isPaidListing(item))
        .slice(0, 3),
  );

  /** This page's own address: the custom link name when there is one */
  const pageSlug = (item: Listing) => item.link ?? item.id;
  const pageUrl = (item: Listing) =>
    props.site
      ? `${window.location.origin}/${pageSlug(item)}`
      : `${discoverUrl()}/${pageSlug(item)}`;

  // old or ID links move to the custom link, keeping ?join
  createEffect(() => {
    const item = server();
    if (item && props.slug !== pageSlug(item))
      navigate(`${props.base}/${pageSlug(item)}${location.search}`, {
        replace: true,
      });
  });

  // Title for the tab, and for people who share it
  // the tab title names the page while it is open
  const previousTitle = document.title;
  onCleanup(() => (document.title = previousTitle));
  createEffect(() => {
    const item = server();
    if (item) document.title = t`${item.name} — Zrzur Discover`;
  });

  const [join, setJoin] = createSignal<JoinState>("idle");
  const isMember = () => !!server() && client().servers.has(server()!.id);

  const openServer = (id: string) =>
    props.site
      ? window.location.assign(`${appUrl()}/server/${id}`)
      : navigate(`/server/${id}`);

  async function joinServer(item: Listing) {
    if (isMember()) return openServer(item.id);
    // the site has no chat: the app takes over and brings them back here
    if (props.site && !isLoggedIn())
      return inApp.open(`/discover/${pageSlug(item)}?join=1`, item.name);

    setJoin("busy");
    try {
      const result = (await client().api.post(`/invites/${item.id as ""}`)) as {
        type: string;
      };
      if (result?.type === "JoinRequest") return setJoin("requested");
      setJoin("idle");
      openServer(item.id);
    } catch (error) {
      const text = JSON.stringify(error);
      if (/Locked|InvitesPaused|NotFound|Banned|InvalidOperation/.test(text))
        setJoin("closed");
      else {
        setJoin("idle");
        showError(error);
      }
    }
  }

  // arriving from the public site with ?join=1: the Join button is ready
  let joinButton: HTMLButtonElement | undefined;
  onMount(() => {
    if (new URLSearchParams(location.search).get("join") === "1")
      queueMicrotask(() => joinButton?.focus());
  });

  let heading: HTMLHeadingElement | undefined;
  createEffect(
    on(
      () => !!server(),
      (loaded) => {
        if (!loaded || !props.takeFocus) return;
        requestAnimationFrame(() => {
          if (document.activeElement === document.body) heading?.focus();
        });
      },
    ),
  );

  const report = (item: Listing) =>
    isLoggedIn()
      ? openModal({
          type: "report_content",
          client: client(),
          target: { kind: "DiscoverServer", id: item.id, label: item.name },
        })
      : // no account: the public report form on the website (DSA Art. 16)
        window.location.assign(
          publicReportUrl("DiscoverServer", pageUrl(item), i18n().locale),
        );

  return (
    <Page data-page data-app={!props.site}>
      <Switch>
        <Match when={server.loading && !server()}>
          <BannerArea data-loading />
          <Columns>
            <Main>
              <SkeletonLine data-size="title" />
              <SkeletonLine />
              <SkeletonLine />
            </Main>
          </Columns>
        </Match>

        <Match when={server.error}>
          <Message>
            <Icon name="warning-circle" size={32} />
            <strong>
              <Trans>This page couldn't be loaded right now.</Trans>
            </strong>
            <SecondaryButton type="button" onClick={() => refetch()}>
              <Trans>Try again</Trans>
            </SecondaryButton>
          </Message>
        </Match>

        <Match when={server() === null}>
          <Message>
            <Icon name="compass" size={32} />
            <strong>
              <Trans>This server isn't on Discover.</Trans>
            </strong>
            <span>
              <Trans>
                Its owner may have taken it off, or the link is mistyped.
              </Trans>
            </span>
            <SecondaryLink href={props.base || "/"}>
              <Trans>Browse Discover</Trans>
            </SecondaryLink>
          </Message>
        </Match>

        <Match when={server()}>
          {(item) => (
            <>
              <BannerArea>
                {/* its own banner, or its portrait in birds */}
                <ListingArt
                  kind="servers"
                  id={item().id}
                  category={item().category}
                  count={item().count}
                  online={item().online}
                  banner={fileUrl(item().banner)}
                  eager
                />
              </BannerArea>

              <Columns>
                <Main data-main>
                  <Identity>
                    <IconFrame>
                      <Avatar
                        size={104}
                        src={fileUrl(item().icon)}
                        fallback={item().name}
                        shape="rounded-square"
                      />
                    </IconFrame>
                    <h1 ref={heading} tabIndex={-1}>
                      <bdi>{item().name}</bdi>
                      <Show when={listingBadge(item())}>
                        {(badge) => (
                          <BadgeMark id={badge()} size="sm" mode="hover" />
                        )}
                      </Show>
                    </h1>
                  </Identity>

                  <Show when={isPaidListing(item())}>
                    <MarkPill listing={item()} />
                  </Show>

                  <section>
                    <h2>
                      <Trans>About this server</Trans>
                    </h2>
                    <Show
                      when={item().description?.trim()}
                      fallback={
                        <Muted>
                          <Trans>No description yet.</Trans>
                        </Muted>
                      }
                    >
                      <ListingAbout text={item().description!} />
                    </Show>
                  </section>

                  <Show when={similar()?.length}>
                    <section data-similar>
                      <h2>
                        <Trans>Similar communities</Trans>
                      </h2>
                      <Similar>
                        <For each={similar()}>
                          {(other) => (
                            <a href={`${props.base}/${pageSlug(other)}`}>
                              <Avatar
                                size={44}
                                src={fileUrl(other.icon)}
                                fallback={other.name}
                                shape="rounded-square"
                              />
                              <span>
                                <strong dir="auto">{other.name}</strong>
                                <small>
                                  <CountLabel
                                    kind="servers"
                                    count={other.count}
                                  />
                                </small>
                              </span>
                            </a>
                          )}
                        </For>
                      </Similar>
                    </section>
                  </Show>
                </Main>

                {/* one frame: the way in, the facts, report */}
                <Aside>
                  <SidePart
                    data-action
                    data-bare={isMember() && !(props.site && !isLoggedIn())}
                    aria-live="polite"
                  >
                    <Show
                      when={join() !== "requested" && join() !== "closed"}
                      fallback={
                        <PrimaryButton type="button" disabled>
                          <Show
                            when={join() === "requested"}
                            fallback={<Trans>Joining is closed</Trans>}
                          >
                            <Trans>Waiting for approval</Trans>
                          </Show>
                        </PrimaryButton>
                      }
                    >
                      <PrimaryButton
                        ref={joinButton}
                        type="button"
                        data-join
                        data-busy={join() === "busy"}
                        disabled={join() === "busy"}
                        onClick={() => joinServer(item())}
                      >
                        <Show
                          when={isMember()}
                          fallback={
                            <span>
                              <Trans>Join {item().name}</Trans>
                            </span>
                          }
                        >
                          <Trans>Go to server</Trans>
                        </Show>
                      </PrimaryButton>
                    </Show>

                    {/* a member needs no notice: the button opens the server */}
                    <Show when={!isMember()}>
                      <Switch
                        fallback={
                          <State data-join-state data-tone="open">
                            <strong>
                              <Trans>Open to everyone</Trans>
                            </strong>
                            <span>
                              <Trans>You join right away.</Trans>
                            </span>
                          </State>
                        }
                      >
                        <Match when={join() === "requested"}>
                          <State data-join-state data-tone="wait">
                            <strong>
                              <Trans>Request sent</Trans>
                            </strong>
                            <span>
                              <Trans>
                                You'll join as soon as a moderator approves it.
                              </Trans>
                            </span>
                          </State>
                        </Match>
                        <Match when={join() === "closed"}>
                          <State data-join-state data-tone="closed">
                            <strong>
                              <Trans>Joining is closed right now</Trans>
                            </strong>
                            <span>
                              <Trans>
                                Try again later, or look at similar communities.
                              </Trans>
                            </span>
                          </State>
                        </Match>
                      </Switch>
                    </Show>

                    <Show when={props.site && !isLoggedIn()}>
                      <small data-visitor-note>
                        <Trans>
                          Browsing needs no account. You sign in or create one
                          before joining, then come back to this server.
                        </Trans>
                      </small>
                    </Show>
                  </SidePart>

                  <SidePart data-facts>
                    <h2>
                      <Trans>Server details</Trans>
                    </h2>
                    <Facts>
                      <Show when={item().online != null}>
                        <div data-live>
                          <dt>
                            <Trans>Online now</Trans>
                          </dt>
                          <dd>
                            <i aria-hidden="true" />
                            {number(item().online!)}
                          </dd>
                        </div>
                      </Show>
                      <div>
                        <dt>
                          <Trans>Members</Trans>
                        </dt>
                        <dd>{number(item().count)}</dd>
                      </div>
                      <Show when={item().category}>
                        <div>
                          <dt>
                            <Trans>Category</Trans>
                          </dt>
                          <dd>
                            <a href={`${props.base}/${item().category}`}>
                              {labels.category(item().category)}
                            </a>
                          </dd>
                        </div>
                      </Show>
                      <Show when={item().language}>
                        <div>
                          <dt>
                            <Trans>Language</Trans>
                          </dt>
                          <dd>{labels.language(item().language)}</dd>
                        </div>
                      </Show>
                    </Facts>
                    <Show when={item().tags.length}>
                      <Tags data-tags aria-label={t`Tags`}>
                        <For each={item().tags}>
                          {(tag) => (
                            <a
                              dir="auto"
                              href={`${props.base}/servers?tag=${encodeURIComponent(tag)}`}
                            >
                              <b aria-hidden="true">#</b>
                              {tag}
                            </a>
                          )}
                        </For>
                      </Tags>
                    </Show>
                  </SidePart>

                  <SidePart>
                    <ReportButton data-report onClick={() => report(item())}>
                      <Trans>Report server</Trans>
                    </ReportButton>
                  </SidePart>
                </Aside>
              </Columns>
            </>
          )}
        </Match>
      </Switch>
      {inApp.dialog()}
    </Page>
  );
}

export const Page = styled("article", {
  base: {
    width: "100%",
    display: "flex",
    flexDirection: "column",
    color: "var(--z-fg-primary)",
  },
});

/** Edge to edge on a phone, a wide picture with corners above that */
export const BannerArea = styled("div", {
  base: {
    position: "relative",
    overflow: "hidden",
    height: "280px",
    borderRadius: "var(--z-shape-card)",
    border: "1px solid var(--dz-edge)",
    backgroundColor: "var(--dz-band)",
    "@media (max-width: 760px)": { height: "176px" },
    _phone: {
      marginInline: "-16px",
      borderRadius: 0,
      borderInline: "none",
      borderTop: "none",
    },
  },
});

export const Columns = styled("div", {
  base: {
    width: "100%",
    maxWidth: "1200px",
    marginInline: "auto",
    padding: "0 0 24px",
    boxSizing: "border-box",
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) 344px",
    gap: "40px",
    "@media (max-width: 900px)": {
      display: "flex",
      flexDirection: "column",
      padding: "0 0 96px",
      gap: "24px",
      // the frame sits after "About"; the similar servers follow
      "& [data-similar]": { order: 2 },
    },
  },
});

export const Main = styled("div", {
  base: {
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "32px",
    // phones: its parts line up with the frame in one column
    "@media (max-width: 900px)": { display: "contents" },
    "& h2": {
      margin: "0 0 12px",
      fontSize: "18px",
      lineHeight: "26px",
      fontWeight: 700,
    },
  },
});

export const Identity = styled("div", {
  base: {
    // above the banner it overlaps
    position: "relative",
    zIndex: 1,
    marginTop: "-56px",
    display: "flex",
    alignItems: "flex-end",
    gap: "20px",
    paddingInlineStart: "24px",
    "& h1": {
      margin: 0,
      paddingBottom: "4px",
      minWidth: 0,
      display: "flex",
      alignItems: "center",
      gap: "8px",
      fontSize: "28px",
      lineHeight: "36px",
      fontWeight: 700,
      overflowWrap: "anywhere",
    },
    "@media (max-width: 760px)": {
      marginTop: "-48px",
      paddingInlineStart: 0,
      flexDirection: "column",
      alignItems: "flex-start",
      gap: "12px",
      "& h1": { fontSize: "24px", lineHeight: "32px", paddingBottom: 0 },
    },
  },
});

export const IconFrame = styled("div", {
  base: {
    flexShrink: 0,
    padding: "6px",
    // the picture's own corner plus the ring, so the ring is even
    borderRadius: "30px",
    background: "var(--dz-page)",
    lineHeight: 0,
    // a bot's picture is round
    "&[data-round='true']": { borderRadius: "50%" },
  },
});

export const Muted = styled("p", {
  base: { margin: 0, fontSize: "15px", color: "var(--z-fg-muted)" },
});

const Similar = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(232px, 1fr))",
    gap: "8px",
    "& a": {
      padding: "12px",
      borderRadius: "var(--z-shape-card)",
      border: "1px solid var(--dz-edge)",
      background: "var(--z-card-bg)",
      display: "flex",
      alignItems: "center",
      gap: "12px",
      color: "inherit",
      textDecoration: "none",
      "&:hover": { background: "var(--z-card-bg-hover)" },
      "&:focus-visible": { outline: "2px solid var(--z-focus)" },
    },
    "& span": {
      minWidth: 0,
      display: "flex",
      flexDirection: "column",
      gap: "2px",
    },
    "& strong": {
      fontSize: "15px",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& small": { fontSize: "12px", color: "var(--z-fg-secondary)" },
  },
});

/** The side column: one frame, its parts split by hairlines */
export const Aside = styled("aside", {
  base: {
    marginTop: "24px",
    minWidth: 0,
    borderRadius: "14px",
    border: "1px solid var(--z-card-border, var(--dz-edge))",
    background: "var(--z-box-bg)",
    position: "sticky",
    top: "80px",
    alignSelf: "start",
    "@media (max-width: 900px)": {
      position: "static",
      alignSelf: "stretch",
      marginTop: 0,
      order: 1,
    },
  },
});

export const SidePart = styled("section", {
  base: {
    padding: "20px 24px",
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    "& + section": { borderTop: "1px solid var(--z-border-subtle)" },
    "& > h2": {
      margin: 0,
      fontSize: "13px",
      lineHeight: "20px",
      fontWeight: 600,
      color: "var(--z-fg-muted)",
    },
    "& > small": {
      fontSize: "13px",
      lineHeight: "20px",
      color: "var(--z-fg-muted)",
    },
    "@media (max-width: 900px)": {
      paddingInline: "16px",
      // phones: the button floats over the page; a member's part holds
      // nothing else, so it takes no room
      "&[data-bare='true']": { padding: 0 },
      "&[data-bare='true'] + section": { borderTop: "none" },
    },
  },
});

/** Who may join, in two quiet lines under the button */
const State = styled("p", {
  base: {
    margin: 0,
    display: "flex",
    flexDirection: "column",
    fontSize: "13px",
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
    "& strong": { fontWeight: 600, color: "var(--z-fg-primary)" },
    "&[data-tone='wait'] strong": { color: "var(--z-warning)" },
    "&[data-tone='closed'] strong": { color: "var(--z-danger)" },
  },
});

/** The server's facts: a label and its value per row */
export const Facts = styled("dl", {
  base: {
    margin: 0,
    "& > div": {
      display: "flex",
      alignItems: "baseline",
      justifyContent: "space-between",
      gap: "16px",
      paddingBlock: "8px",
      "&:first-child": { paddingTop: 0 },
      "& + div": { borderTop: "1px solid var(--z-border-subtle)" },
    },
    "& dt": {
      fontSize: "14px",
      lineHeight: "20px",
      color: "var(--z-fg-secondary)",
    },
    "& dd": {
      margin: 0,
      minWidth: 0,
      fontSize: "14px",
      lineHeight: "20px",
      fontWeight: 600,
      textAlign: "end",
      overflowWrap: "anywhere",
    },
    "& [data-live] dd i": {
      display: "inline-block",
      width: "8px",
      height: "8px",
      marginInlineEnd: "6px",
      borderRadius: "50%",
      background: "var(--z-live)",
    },
    "& a": {
      color: "var(--z-fg-primary)",
      textDecoration: "underline",
      textDecorationColor: "var(--z-fg-muted)",
      textUnderlineOffset: "3px",
      _hover: { textDecorationColor: "currentColor" },
      _focusVisible: { outline: "2px solid var(--z-focus)" },
      "@media (max-width: 900px)": {
        minHeight: "44px",
        display: "inline-flex",
        alignItems: "center",
      },
    },
  },
});

export const Tags = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px",
    "& a": {
      minHeight: "28px",
      "@media (max-width: 900px)": { minHeight: "44px" },
      paddingInline: "10px",
      borderRadius: "6px",
      background: "var(--z-nav-selected)",
      color: "var(--z-fg-primary)",
      fontSize: "13px",
      fontWeight: 500,
      display: "inline-flex",
      alignItems: "center",
      textDecoration: "none",
      // "#tag" as one word, as on the cards
      "& > b": { color: "var(--dz-mark)", fontWeight: 700 },
      _hover: { background: "var(--z-border-strong)" },
      _focusVisible: { outline: "2px solid var(--z-focus)" },
    },
  },
});

/** Report: a quiet line at the foot of the frame */
export const QuietButton = styled("button", {
  base: {
    alignSelf: "flex-start",
    minHeight: "24px",
    padding: 0,
    border: 0,
    background: "transparent",
    color: "var(--z-fg-secondary)",
    font: "inherit",
    fontSize: "13px",
    lineHeight: "20px",
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    cursor: "pointer",
    "--z-icon-color": "currentColor",
    _hover: { color: "var(--z-fg-primary)" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
    "@media (max-width: 900px)": { minHeight: "44px" },
  },
});

const buttonBase = {
  minHeight: "44px",
  paddingInline: "16px",
  borderRadius: "10px",
  font: "inherit",
  fontSize: "15px",
  fontWeight: 600,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "8px",
  cursor: "pointer",
  textDecoration: "none",
  transition: "background-color 120ms cubic-bezier(0.2, 0, 0, 1)",
  "&:focus-visible": {
    outline: "2px solid var(--z-focus)",
    outlineOffset: "2px",
  },
  "&:disabled": { cursor: "default" },
} as const;

export const PrimaryButton = styled("button", {
  base: {
    ...buttonBase,
    minHeight: "48px",
    fontSize: "16px",
    border: 0,
    background: "var(--z-accent-fill)",
    color: "var(--z-on-accent)",
    "& > span": { overflow: "hidden", textOverflow: "ellipsis" },
    "&:hover:not(:disabled)": { background: "var(--z-accent-hover)" },
    "&:active:not(:disabled)": { background: "var(--z-accent-pressed)" },
    "&[data-busy='true']": { opacity: 0.7 },
    "&:disabled:not([data-busy='true'])": {
      background: "var(--dz-page)",
      color: "var(--z-fg-muted)",
      border: "1px solid var(--dz-edge)",
    },
    // phones: always in reach of the thumb, over the page
    "@media (max-width: 900px)": {
      position: "fixed",
      insetInline: "16px",
      bottom: "calc(16px + var(--z-safe-bottom))",
      minHeight: "44px",
      zIndex: 10,
      boxShadow: "0 12px 32px rgb(0 0 0 / 0.45)",
    },
    // in the app the phone's tab bar floats at the bottom: stand above it
    _phone: { "[data-app='true'] &": { bottom: "76px" } },
  },
});

export const SecondaryButton = styled("button", {
  base: {
    ...buttonBase,
    flex: 1,
    border: "1px solid var(--z-border-strong)",
    background: "transparent",
    color: "var(--z-fg-primary)",
    "&:hover": { background: "var(--z-nav-hover)" },
  },
});

const SecondaryLink = styled("a", {
  base: {
    ...buttonBase,
    border: "1px solid var(--z-border-strong)",
    color: "var(--z-fg-primary)",
    "&:hover": { background: "var(--z-nav-hover)" },
  },
});

const Message = styled("div", {
  base: {
    maxWidth: "480px",
    margin: "80px auto",
    padding: "0 16px",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "12px",
    textAlign: "center",
    color: "var(--z-fg-secondary)",
    "& strong": { fontSize: "18px", color: "var(--z-fg-primary)" },
  },
});

export const SkeletonLine = styled("div", {
  base: {
    height: "16px",
    width: "70%",
    borderRadius: "6px",
    background: "var(--z-card-bg)",
    "&[data-size='title']": { height: "32px", width: "40%", marginTop: "24px" },
  },
});
