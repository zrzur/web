import {
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createResource,
  createSignal,
  on,
  onMount,
} from "solid-js";

import { Plural, Trans, useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { billingPlans, refreshBilling } from "@revolt/client/billing";
import {
  type ServerTag as ServerTagValue,
  SERVER_TAG_BASE_BADGES,
  SERVER_TAG_COLOURS,
  SERVER_TAG_MAX,
  SERVER_TAG_PACKS,
  cooldownMinutes,
  forgetServerTag,
  isTagColour,
  normaliseServerTag,
  notEnoughWings,
  perkRequired,
  perkWings,
  serverTagApi,
  serverTagOfServer,
  serverTagProblem,
  tagCooldown,
  tagInvalid,
} from "@revolt/client/serverTags";
import { TranslatedError } from "@revolt/i18n/errors";
import { useModals } from "@revolt/modal";
import { Button, ColourWell, SettingsSaveBar, TextField } from "@revolt/ui";
import { ServerTag } from "@revolt/ui/components/features/profiles/ServerTag";
import {
  ServerTagBadge,
  naturalBadgeColour,
} from "@revolt/ui/components/features/profiles/ServerTagBadge";
import { Icon } from "@revolt/ui/icons/Icon";

import {
  loadPerks,
  serverPerks,
} from "../../../../../src/interface/perks/serverPerks";
import { Anchor, PageWithAside, missing } from "./layout";
import { useServerTagLabels } from "./serverTagLabels";
import { ServerTagPreview } from "./ServerTagPreview";

/**
 * Server tag (proposal 0025, like Discord's Server Tags): turn the tag on
 * with Wings, then choose its text (up to 4 characters), badge and colour,
 * with a live preview. Badge packs unlock more badges. Every change takes
 * the tag off its wearers, who choose it again to show the new look.
 */
export function ServerTagSettings(props: { server: Server }) {
  const { t } = useLingui();
  const client = useClient();
  const { openModal } = useModals();
  const labels = useServerTagLabels();
  const api = () => serverTagApi(client());

  onMount(() => {
    if (!billingPlans()) refreshBilling(client());
  });

  // the stored tag (only the full server object carries it)
  const [stored, { mutate: setStored }] = createResource(
    () => props.server.id,
    (id) =>
      api()
        .server(id)
        .then(serverTagOfServer)
        .catch(() => null),
  );
  const perks = () => serverPerks(client(), props.server.id);
  const reloadPerks = () => loadPerks(client(), props.server.id, true);

  // Wings not on sale (self-hosted, billing off): every perk is on, free
  const storeClosed = () => !!billingPlans() && !billingPlans()!.available;
  const isActive = (perk: string) =>
    storeClosed() || !!perks().active?.includes(perk);
  const isChosen = (perk: string) => !!perks().chosen?.includes(perk);
  const tagOn = () => isActive("server_tag");
  const price = (perk: string) =>
    perkWings({ catalog: perks().catalog ?? [] }, perk);
  const free = () =>
    perks().wings?.free ?? props.server.supercharge?.count ?? 0;

  // the draft: from the stored tag, else a new one
  const [text, setText] = createSignal("");
  const [badge, setBadge] = createSignal("shield");
  const [colour, setColour] = createSignal(naturalBadgeColour("shield"));
  const fill = (tag: ServerTagValue | null | undefined) => {
    setText(tag?.tag ?? "");
    setBadge(tag?.badge ?? "shield");
    setColour(
      isTagColour(tag?.colour)
        ? tag!.colour
        : naturalBadgeColour(tag?.badge ?? "shield"),
    );
  };
  createEffect(on(stored, (tag) => fill(tag)));

  // a new badge comes in its own colour, as on Discord; the colours below
  // can change it after
  const pickBadge = (value: string) => {
    setBadge(value);
    setColour(naturalBadgeColour(value));
  };

  const draft = () => ({
    tag: normaliseServerTag(text()),
    badge: badge(),
    colour: colour().toLowerCase(),
  });
  const problem = () => serverTagProblem(text());
  const changed = () => {
    const now = stored();
    const next = draft();
    return (
      !now ||
      now.tag !== next.tag ||
      now.badge !== next.badge ||
      now.colour.toLowerCase() !== next.colour
    );
  };

  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<unknown>();
  const [saved, setSaved] = createSignal(false);
  const [confirmOff, setConfirmOff] = createSignal(false);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(undefined);
    setSaved(false);
    try {
      await action();
      return true;
    } catch (err) {
      setError(err);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const give = () =>
    openModal({ type: "supercharge_server", server: props.server });

  const turnOn = (perk: string) =>
    run(async () => {
      await api().perkOn(props.server.id, perk);
      reloadPerks();
    });

  const turnOff = () =>
    run(async () => {
      await api().perkOff(props.server.id, "server_tag");
      // every wearer loses it; the stored tag is kept for later
      forgetServerTag(props.server.id);
      setConfirmOff(false);
      reloadPerks();
    });

  const save = () =>
    run(async () => {
      const answer = await api().setTag(props.server.id, draft());
      setStored(serverTagOfServer(answer) ?? { ...draft() });
      // the change takes it off everyone wearing it
      forgetServerTag(props.server.id);
      setSaved(true);
    });

  const remove = () =>
    run(async () => {
      await api().removeTag(props.server.id);
      setStored(null);
      fill(null);
      forgetServerTag(props.server.id);
    });

  /** The badge is allowed by the perks on now */
  const badgeAllowed = (value: string) =>
    (SERVER_TAG_BASE_BADGES as readonly string[]).includes(value) ||
    SERVER_TAG_PACKS.some(
      (pack) =>
        isActive(pack.id) && (pack.badges as readonly string[]).includes(value),
    );

  /** What the server said, in words; else the app's usual error text */
  const problemText = () => {
    const err = error();
    const wait = tagCooldown(err);
    if (wait !== undefined)
      return t`You changed the tag recently. You can change it again in ${cooldownMinutes(wait)} min.`;
    const wings = notEnoughWings(err);
    if (wings)
      return t`This needs ${wings.needed} Wings. The server has ${wings.free} free.`;
    const perk = perkRequired(err);
    if (perk) return t`Turn on ${labels.perk(perk)} first.`;
    const invalid = tagInvalid(err);
    if (invalid) {
      if (invalid.field === "badge") return t`This badge isn't unlocked.`;
      if (invalid.field === "colour") return t`Choose a colour.`;
      return t`This tag can't be used. Try other characters.`;
    }
    return undefined;
  };

  // what the preview shows: the draft while it is valid, else the saved
  // tag, else an example
  const previewLook = (): ServerTagValue => {
    if (tagOn() && draft().tag && !problem()) return draft();
    const now = stored();
    if (now) return now;
    return {
      tag: "ZRZ",
      badge: "shield",
      colour: naturalBadgeColour("shield"),
    };
  };

  const errorBox = () => (
    <Show when={error()}>
      <Problem role="alert" data-testid="server-tag-error">
        <Show
          when={problemText()}
          fallback={<TranslatedError error={error()} />}
        >
          {problemText()}
        </Show>
      </Problem>
    </Show>
  );

  return (
    <>
      <PageWithAside aside={<ServerTagPreview look={previewLook()} />}>
        <Switch>
          <Match when={!tagOn()}>
            <Anchor
              id="server-tag"
              needs={missing(props.server, "ManageServer")}
            >
              <Intro data-testid="server-tag-off">
                <IntroBadges aria-hidden="true">
                  <For each={INTRO_LOOKS}>
                    {(look) => <ServerTag look={look} inert />}
                  </For>
                </IntroBadges>
                <IntroText>
                  <strong>
                    <Trans>Give your server a tag</Trans>
                  </strong>
                  <span>
                    <Trans>
                      Up to 4 characters with a badge and a colour. Members can
                      wear it beside their names.
                    </Trans>
                  </span>
                </IntroText>
                <IntroFoot>
                  <IntroPrice>
                    <Icon name="feather" size={16} />
                    <span>
                      <Plural
                        value={price("server_tag")}
                        one="Costs # Wing"
                        other="Costs # Wings"
                      />
                    </span>
                    <small>
                      <Show
                        when={isChosen("server_tag")}
                        fallback={
                          <Plural
                            value={free()}
                            one="The server has # Wing free."
                            other="The server has # Wings free."
                          />
                        }
                      >
                        <Trans>
                          Turned on, but the server's Wings don't pay for it
                          now. Give Wings to bring it back.
                        </Trans>
                      </Show>
                    </small>
                  </IntroPrice>
                  <Show
                    when={
                      !isChosen("server_tag") && free() >= price("server_tag")
                    }
                    fallback={
                      <Button data-testid="server-tag-give" onPress={give}>
                        <Icon name="feather" size={16} />
                        <Trans>Give Wings</Trans>
                      </Button>
                    }
                  >
                    <Button
                      isDisabled={busy()}
                      data-testid="server-tag-turn-on"
                      onPress={() => void turnOn("server_tag")}
                    >
                      <Trans>Turn on</Trans>
                    </Button>
                  </Show>
                </IntroFoot>
              </Intro>
              {errorBox()}
            </Anchor>
          </Match>

          <Match when={tagOn()}>
            <Anchor
              id="server-tag"
              needs={missing(props.server, "ManageServer")}
              title={<Trans>Tag</Trans>}
              description={
                <Trans>
                  Up to 4 letters, digits or signs. Members wear it beside their
                  names.
                </Trans>
              }
            >
              <TextField
                aria-label={t`Tag`}
                value={text()}
                maxlength={SERVER_TAG_MAX}
                counter
                required
                dir="ltr"
                placeholder="ZRZ"
                error={
                  text() && problem()
                    ? problem() === "length"
                      ? t`Use 1 to 4 characters.`
                      : t`Use letters, digits and ! ? & + - _ . # @ $ * ^ ~ = : only.`
                    : undefined
                }
                onInput={(event) =>
                  setText(normaliseServerTag(event.currentTarget.value))
                }
                data-testid="server-tag-text"
              />
            </Anchor>

            <Anchor
              id="server-tag-badge"
              needs={missing(props.server, "ManageServer")}
              title={<Trans>Badge</Trans>}
              description={
                <Trans>Shown before the tag. Badge packs add more.</Trans>
              }
            >
              <Panel>
                <BadgeGrid
                  role="radiogroup"
                  aria-label={t`Badge`}
                  data-testid="server-tag-badges"
                  style={{ "--team-tag": colour() }}
                >
                  <For each={SERVER_TAG_BASE_BADGES}>
                    {(value) => (
                      <BadgeChoice
                        value={value}
                        label={labels.badge(value)}
                        checked={badge() === value}
                        onPick={() => pickBadge(value)}
                      />
                    )}
                  </For>
                </BadgeGrid>

                <For each={SERVER_TAG_PACKS}>
                  {(pack) => (
                    <Pack data-testid={`server-tag-pack-${pack.id}`}>
                      <PackHead>
                        <span id={`pack-${pack.id}`}>
                          {labels.perk(pack.id)}
                        </span>
                        <Show when={!isActive(pack.id)}>
                          <small data-testid="server-tag-pack-locked">
                            <Icon name="lock-simple" size={14} />
                            <Plural
                              value={price(pack.id)}
                              one="# Wing"
                              other="# Wings"
                            />
                          </small>
                          <PackAction>
                            <Show
                              when={
                                !isChosen(pack.id) && free() >= price(pack.id)
                              }
                              fallback={
                                <Button
                                  size="xs"
                                  variant="tonal"
                                  onPress={give}
                                  data-testid="server-tag-pack-give"
                                >
                                  <Trans>Give Wings</Trans>
                                </Button>
                              }
                            >
                              <Button
                                size="xs"
                                variant="tonal"
                                isDisabled={busy()}
                                data-testid="server-tag-pack-unlock"
                                onPress={() => void turnOn(pack.id)}
                              >
                                <Trans>Unlock</Trans>
                              </Button>
                            </Show>
                          </PackAction>
                        </Show>
                      </PackHead>
                      <BadgeGrid
                        role="radiogroup"
                        aria-labelledby={`pack-${pack.id}`}
                        data-locked={!isActive(pack.id) ? "" : undefined}
                        style={{ "--team-tag": colour() }}
                      >
                        <For each={pack.badges}>
                          {(value) => (
                            <BadgeChoice
                              value={value}
                              label={labels.badge(value)}
                              checked={badge() === value}
                              disabled={!isActive(pack.id)}
                              onPick={() => pickBadge(value)}
                            />
                          )}
                        </For>
                      </BadgeGrid>
                    </Pack>
                  )}
                </For>
              </Panel>
            </Anchor>

            <Anchor
              id="server-tag-colour"
              needs={missing(props.server, "ManageServer")}
              title={<Trans>Tag colour</Trans>}
              description={
                <Trans>
                  The badge takes this colour. The first is its own.
                </Trans>
              }
            >
              <Panel>
                <BadgeGrid
                  role="radiogroup"
                  aria-label={t`Tag colour`}
                  data-testid="server-tag-colours"
                  style={{ "--team-tag": colour() }}
                >
                  <For
                    each={[
                      naturalBadgeColour(badge()),
                      ...SERVER_TAG_COLOURS.filter(
                        (value) => value !== naturalBadgeColour(badge()),
                      ),
                    ]}
                  >
                    {(value) => (
                      <button
                        type="button"
                        role="radio"
                        aria-checked={colour().toLowerCase() === value}
                        aria-label={value}
                        title={value}
                        data-colour={value}
                        onClick={() => setColour(value)}
                      >
                        <ServerTagBadge
                          name={badge()}
                          colour={value}
                          size={32}
                        />
                      </button>
                    )}
                  </For>
                  <ColourWell
                    label={t`Tag colour`}
                    value={colour()}
                    onInput={setColour}
                  />
                </BadgeGrid>
              </Panel>
              <Note>
                <Icon name="info" size={16} />
                <span>
                  <Trans>
                    Every change takes the tag off everyone wearing it; they
                    choose it again to show the new look. After a change, the
                    tag can't be changed again for a while.
                  </Trans>
                </span>
              </Note>
              {errorBox()}
              <Show when={saved()}>
                <Saved role="status">
                  <Trans>Saved.</Trans>
                </Saved>
              </Show>
            </Anchor>

            <Show when={stored() || !storeClosed()}>
              <Anchor
                id="server-tag-manage"
                needs={missing(props.server, "ManageServer")}
                title={<Trans>Manage the tag</Trans>}
              >
                <Panel>
                  <Show when={stored()}>
                    <ManageRow>
                      <div>
                        <strong>
                          <Trans>Remove tag</Trans>
                        </strong>
                        <span>
                          <Trans>
                            Takes the tag off everyone. The perk stays on.
                          </Trans>
                        </span>
                      </div>
                      <Button
                        size="sm"
                        variant="tonal"
                        isDisabled={busy()}
                        data-testid="server-tag-remove"
                        onPress={() => void remove()}
                      >
                        <Trans>Remove tag</Trans>
                      </Button>
                    </ManageRow>
                  </Show>
                  <Show when={!storeClosed()}>
                    <ManageRow>
                      <div>
                        <strong>
                          <Trans>Turn off</Trans>
                        </strong>
                        <span>
                          <Show
                            when={confirmOff()}
                            fallback={
                              <Trans>Frees its Wings for other perks.</Trans>
                            }
                          >
                            <Trans>
                              Turn off the server tag? Everyone wearing it loses
                              it, and its badge packs turn off too.
                            </Trans>
                          </Show>
                        </span>
                      </div>
                      <Show
                        when={confirmOff()}
                        fallback={
                          <Button
                            size="sm"
                            variant="tonal"
                            isDisabled={busy()}
                            data-testid="server-tag-turn-off"
                            onPress={() => setConfirmOff(true)}
                          >
                            <Trans>Turn off</Trans>
                          </Button>
                        }
                      >
                        <Confirm role="group">
                          <Button
                            size="sm"
                            variant="text"
                            onPress={() => setConfirmOff(false)}
                          >
                            <Trans>Cancel</Trans>
                          </Button>
                          <Button
                            size="sm"
                            variant="error"
                            isDisabled={busy()}
                            data-testid="server-tag-turn-off-confirm"
                            onPress={() => void turnOff()}
                          >
                            <Trans>Turn off</Trans>
                          </Button>
                        </Confirm>
                      </Show>
                    </ManageRow>
                  </Show>
                </Panel>
              </Anchor>
            </Show>
          </Match>
        </Switch>
      </PageWithAside>

      <SettingsSaveBar
        show={tagOn() && !!text() && changed()}
        saving={busy()}
        canSave={!problem() && badgeAllowed(badge())}
        onReset={() => fill(stored())}
        onSave={() => void save()}
      />
    </>
  );
}

/** The examples on the card before the tag is turned on */
const INTRO_LOOKS: ServerTagValue[] = [
  { tag: "ZRZ", badge: "shield", colour: naturalBadgeColour("shield") },
  { tag: "GG", badge: "flame", colour: naturalBadgeColour("flame") },
  { tag: "CAFE", badge: "heart", colour: naturalBadgeColour("heart") },
];

/** One badge to pick */
function BadgeChoice(props: {
  value: string;
  label: string;
  checked: boolean;
  disabled?: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={props.checked}
      aria-label={props.label}
      title={props.label}
      disabled={props.disabled}
      data-badge={props.value}
      onClick={() => props.onPick()}
    >
      <ServerTagBadge name={props.value} size={32} />
    </button>
  );
}

const PackHead = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "8px",
    width: "100%",
    "& small": {
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      fontSize: "12px",
      fontWeight: 400,
      color: "var(--z-fg-muted)",
      "--z-icon-color": "var(--z-fg-muted)",
    },
  },
});

/** The badge picker, as the team form drew it */
const BadgeGrid = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, 44px)",
    gap: "6px",
    justifyContent: "start",
    "@media (max-width: 640px)": {
      gridTemplateColumns: "repeat(6, minmax(0, 44px))",
    },
    "& button": {
      display: "grid",
      placeItems: "center",
      width: "44px",
      height: "44px",
      borderRadius: "10px",
      border: "1px solid var(--z-btn-surface-border)",
      background: "var(--z-btn-surface-bg)",
      color: "var(--z-fg-secondary)",
      cursor: "pointer",
      _hover: { color: "var(--z-fg-primary)" },
      _focusVisible: {
        outline: "2px solid var(--z-focus)",
        outlineOffset: "1px",
      },
      // locked: dimmed, as on Discord, so the pack still shows what it gives
      _disabled: { cursor: "default", "& > svg": { opacity: 0.35 } },
      "&[aria-checked=true]": {
        color: "var(--team-tag, var(--z-accent))",
        borderColor: "var(--team-tag, var(--z-accent))",
        background:
          "color-mix(in srgb, var(--team-tag, var(--z-accent)) 14%, transparent)",
      },
      "@media (max-width: 640px)": { width: "100%", height: "44px" },
    },
    "& > label": { width: "44px", height: "44px" },
  },
});

const Confirm = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "8px",
    fontSize: "13px",
    color: "var(--z-fg-secondary)",
  },
});

const Problem = styled("p", {
  base: { margin: 0, fontSize: "13px", color: "var(--z-danger)" },
});

const Saved = styled("p", {
  base: { margin: 0, fontSize: "13px", color: "var(--z-success)" },
});

/** The card before the tag is on: examples, what it is, the price */
const Intro = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    padding: "20px",
    borderRadius: "var(--z-radius-lg, 14px)",
    border: "1px solid var(--z-border-soft)",
    background:
      "linear-gradient(160deg, color-mix(in srgb, var(--z-accent) 10%, var(--z-bg-card, var(--z-bg-panel))), var(--z-bg-card, var(--z-bg-panel)) 60%)",
  },
});

const IntroBadges = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px",
    "--team-tag-space": "0px",
    "& [data-server-tag]": {
      transform: "scale(1.15)",
      transformOrigin: "left center",
    },
  },
});

const IntroText = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    "& strong": {
      fontSize: "18px",
      lineHeight: "24px",
      color: "var(--z-fg-primary)",
    },
    "& span": {
      fontSize: "14px",
      lineHeight: "20px",
      color: "var(--z-fg-secondary)",
    },
  },
});

const IntroFoot = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "12px",
    paddingTop: "16px",
    borderTop: "1px solid var(--z-border-subtle)",
  },
});

const IntroPrice = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "auto minmax(0, 1fr)",
    columnGap: "8px",
    alignItems: "center",
    minWidth: 0,
    fontSize: "14px",
    fontWeight: 600,
    color: "var(--z-fg-primary)",
    "--z-icon-color": "var(--z-accent)",
    "& small": {
      gridColumn: "2",
      fontSize: "13px",
      fontWeight: 400,
      color: "var(--z-fg-muted)",
    },
  },
});

/** A box around a group of choices, as the other settings pages draw it */
const Panel = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    padding: "16px",
    borderRadius: "var(--z-box-radius)",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
    minWidth: 0,
  },
});

/** One badge pack: its name, lock and price, then its badges */
const Pack = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    paddingTop: "16px",
    borderTop: "1px solid var(--z-border-subtle)",
    fontSize: "13px",
    fontWeight: 600,
    color: "var(--z-fg-secondary)",
  },
});

const PackAction = styled("span", {
  base: { marginInlineStart: "auto" },
});

const ManageRow = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "12px",
    "& + &": {
      paddingTop: "16px",
      borderTop: "1px solid var(--z-border-subtle)",
    },
    "& > div": {
      display: "flex",
      flexDirection: "column",
      gap: "2px",
      flex: "1 1 220px",
      minWidth: 0,
      fontSize: "13px",
      color: "var(--z-fg-muted)",
    },
    "& strong": {
      fontSize: "14px",
      fontWeight: 600,
      color: "var(--z-fg-primary)",
    },
  },
});

const Note = styled("p", {
  base: {
    display: "flex",
    alignItems: "flex-start",
    gap: "8px",
    margin: 0,
    fontSize: "13px",
    lineHeight: "18px",
    color: "var(--z-fg-muted)",
    "--z-icon-color": "var(--z-fg-muted)",
    "& > i, & > svg": { flexShrink: 0, marginTop: "1px" },
  },
});
