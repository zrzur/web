import { For, Show, createSignal, onMount } from "solid-js";

import { Plural, Trans, useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import {
  billingPlans,
  formatMegabytes,
  nextLevel,
  refreshBilling,
} from "@revolt/client/billing";
import {
  DEFAULT_PERKS,
  forgetServerTag,
  movePerk,
  notEnoughWings,
  perkRequired,
  serverTagApi,
} from "@revolt/client/serverTags";
import { TranslatedError } from "@revolt/i18n/errors";
import { useModals } from "@revolt/modal";
import {
  Button,
  Column,
  IconButton,
  SettingsRow,
  SettingsSection,
} from "@revolt/ui";
import { FeatherIcon } from "@revolt/ui/icons/FeatherIcon";
import { Icon } from "@revolt/ui/icons/Icon";

import {
  loadPerks,
  serverPerks,
} from "../../../../../src/interface/perks/serverPerks";
import { useServerTagLabels } from "./serverTagLabels";

/**
 * Wings and what they unlock: the server's level, how far the next level is,
 * and the perks of every level. Giving Wings happens in the Wings window.
 */
export function WingsSettings(props: { server: Server }) {
  const { i18n } = useLingui();
  const client = useClient();
  const { openModal } = useModals();

  onMount(() => {
    if (!billingPlans()) refreshBilling(client());
  });

  const levels = () => billingPlans()?.levels ?? [];
  // the store is closed (Wings not on sale yet): the server then treats every
  // server as the top level for tickets, applications and tournaments
  const storeClosed = () => !!billingPlans() && !billingPlans()!.available;
  const placed = () => props.server.supercharge?.count ?? 0;
  // the level counts only the Wings the active perks do not use
  const perks = () => serverPerks(client(), props.server.id);
  const count = () => Math.max(0, placed() - (perks().wings?.used ?? 0));
  const level = () => props.server.supercharge?.level ?? 0;
  const next = () => nextLevel(count());
  const stream = (resolution: number[], fps: number) =>
    `${resolution[1]}p${fps}`;

  const give = () =>
    openModal({ type: "supercharge_server", server: props.server });

  return (
    <Column gap="xl">
      <SettingsSection
        title={<Trans>Progress</Trans>}
        description={
          <Trans>
            Members give the server Wings. More Wings unlock higher levels and
            their perks for everyone.
          </Trans>
        }
        aside={
          <Button size="sm" shape="square" onPress={give}>
            <Icon name="feather" size={16} />
            <Trans>Give Wings</Trans>
          </Button>
        }
      >
        <Show when={storeClosed()}>
          <SettingsRow
            icon={<Icon name="lock-simple-open" size={20} />}
            title={<Trans>Unlocked while Wings aren't on sale</Trans>}
            description={
              <Trans>
                Wings aren't on sale yet. Until they are, tickets, applications
                and tournaments work on every server as if it had the highest
                level.
              </Trans>
            }
          />
        </Show>
        <SettingsRow
          icon={<FeatherIcon size={20} />}
          title={
            <Show
              when={level()}
              fallback={
                <Show
                  when={storeClosed()}
                  fallback={<Trans>No level yet</Trans>}
                >
                  <Trans>No Wings yet</Trans>
                </Show>
              }
            >
              <Trans>Level {level()}</Trans>
            </Show>
          }
          description={
            <Show
              when={next()}
              fallback={<Trans>{count()} Wings · highest level reached</Trans>}
            >
              <Trans>
                {count()} Wings · {Math.max(0, next()!.supercharges - count())}{" "}
                more to level {next()!.level}
              </Trans>
            </Show>
          }
        />
        <Show when={next()}>
          <Progress aria-hidden="true">
            <i
              style={{
                width: `${Math.min(100, (count() / next()!.supercharges) * 100)}%`,
              }}
            />
          </Progress>
        </Show>
      </SettingsSection>

      <PerksSection server={props.server} storeClosed={storeClosed()} />

      <For each={levels()}>
        {(entry) => (
          <SettingsSection
            title={<Trans>Level {entry.level}</Trans>}
            description={
              <Show
                when={level() >= entry.level}
                fallback={<Trans>From {entry.supercharges} Wings</Trans>}
              >
                <Trans>Unlocked</Trans>
              </Show>
            }
          >
            <Perks data-unlocked={level() >= entry.level}>
              <li>
                <Icon name="smiley" size={16} />
                <Trans>{entry.server_emoji} emoji slots</Trans>
              </li>
              <li>
                <Icon name="upload-simple" size={16} />
                <Trans>
                  {formatMegabytes(entry.attachments, i18n().locale)} uploads
                  for everyone
                </Trans>
              </li>
              <li>
                <Icon name="microphone" size={16} />
                <Trans>{entry.voice_bitrate / 1000} kbps voice</Trans>
              </li>
              <li>
                <Icon name="monitor-arrow-up" size={16} />
                <Trans>
                  {stream(entry.video_resolution, entry.video_framerate)}{" "}
                  streams
                </Trans>
              </li>
              <Show when={entry.vanity_invite}>
                <li>
                  <Icon name="link" size={16} />
                  <Trans>Custom invite link zrzur.cc/your-name</Trans>
                </li>
              </Show>
            </Perks>
          </SettingsSection>
        )}
      </For>
    </Column>
  );
}

/**
 * Perks (proposal 0025, like Discord's extra perks): bought with Wings
 * apart from the level. Each perk with its price, whether the Wings pay for
 * it now, a way to turn it on or off, and its place in the order: when
 * Wings fall, the perks at the top stay.
 */
function PerksSection(props: { server: Server; storeClosed: boolean }) {
  const { t } = useLingui();
  const client = useClient();
  const labels = useServerTagLabels();
  const api = () => serverTagApi(client());
  const perks = () => serverPerks(client(), props.server.id);
  const reload = () => loadPerks(client(), props.server.id, true);

  const catalog = () => perks().catalog ?? DEFAULT_PERKS;
  const chosen = () => perks().chosen ?? [];
  const isChosen = (id: string) => chosen().includes(id);
  const isActive = (id: string) =>
    props.storeClosed || !!perks().active?.includes(id);
  /** Chosen ones first, in their order, then the rest as the catalog lists them */
  const ordered = () => [
    ...chosen()
      .map((id) => catalog().find((perk) => perk.id === id))
      .filter((perk) => !!perk),
    ...catalog().filter((perk) => !isChosen(perk.id)),
  ];

  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<unknown>();

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(undefined);
    try {
      await action();
      reload();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const toggle = (id: string) =>
    run(async () => {
      if (isChosen(id)) {
        await api().perkOff(props.server.id, id);
        if (id === "server_tag") forgetServerTag(props.server.id);
      } else await api().perkOn(props.server.id, id);
    });
  const move = (id: string, by: -1 | 1) =>
    run(() => api().reorder(props.server.id, movePerk(chosen(), id, by)));

  const problemText = () => {
    const wings = notEnoughWings(error());
    if (wings)
      return wings.needed === 1
        ? t`This needs 1 Wing. The server has ${wings.free} free.`
        : t`This needs ${wings.needed} Wings. The server has ${wings.free} free.`;
    const perk = perkRequired(error());
    if (perk) return t`Turn on ${labels.perk(perk)} first.`;
    return undefined;
  };

  return (
    <SettingsSection
      title={<Trans>Perks</Trans>}
      description={
        <Trans>
          Extra perks are bought with Wings apart from the level. When Wings
          fall, the perks at the top of the list stay on.
        </Trans>
      }
    >
      <div data-section="perks" data-testid="wings-perks">
        <For each={ordered()}>
          {(perk) => (
            <SettingsRow
              data-testid={`perk-${perk.id}`}
              icon={
                <Icon
                  name={
                    perk.id === "server_tag" ? "identification-badge" : "seal"
                  }
                  size={20}
                />
              }
              title={labels.perk(perk.id)}
              description={
                <PerkState>
                  <Show when={perk.wings > 0} fallback={<Trans>Free</Trans>}>
                    <Plural value={perk.wings} one="# Wing" other="# Wings" />
                  </Show>
                  <span aria-hidden="true">·</span>
                  <Show
                    when={isActive(perk.id)}
                    fallback={
                      <Show
                        when={isChosen(perk.id)}
                        fallback={<Trans>Off</Trans>}
                      >
                        <span data-tone="inactive">
                          <Trans>Inactive: not enough Wings</Trans>
                        </span>
                      </Show>
                    }
                  >
                    <span data-tone="active">
                      <Trans>Active</Trans>
                    </span>
                  </Show>
                </PerkState>
              }
              control={() => (
                <PerkControls>
                  <Show when={isChosen(perk.id) && !props.storeClosed}>
                    <IconButton
                      type="button"
                      aria-label={t`Move up`}
                      isDisabled={busy() || chosen().indexOf(perk.id) === 0}
                      onPress={() => void move(perk.id, -1)}
                    >
                      <Icon name="caret-up" size={18} />
                    </IconButton>
                    <IconButton
                      type="button"
                      aria-label={t`Move down`}
                      isDisabled={
                        busy() ||
                        chosen().indexOf(perk.id) === chosen().length - 1
                      }
                      onPress={() => void move(perk.id, 1)}
                    >
                      <Icon name="caret-down" size={18} />
                    </IconButton>
                  </Show>
                  <Show when={!props.storeClosed}>
                    <Button
                      size="sm"
                      variant={isChosen(perk.id) ? "tonal" : "filled"}
                      isDisabled={busy()}
                      data-testid={`perk-toggle-${perk.id}`}
                      onPress={() => void toggle(perk.id)}
                    >
                      <Show
                        when={isChosen(perk.id)}
                        fallback={<Trans>Turn on</Trans>}
                      >
                        <Trans>Turn off</Trans>
                      </Show>
                    </Button>
                  </Show>
                </PerkControls>
              )}
            />
          )}
        </For>
        <Show when={error()}>
          <PerkProblem role="alert" data-testid="perks-error">
            <Show
              when={problemText()}
              fallback={<TranslatedError error={error()} />}
            >
              {problemText()}
            </Show>
          </PerkProblem>
        </Show>
      </div>
    </SettingsSection>
  );
}

const PerkState = styled("span", {
  base: {
    display: "inline-flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "4px",
    "& [data-tone=active]": { color: "var(--z-status-success, var(--z-fg-primary))" },
    "& [data-tone=inactive]": {
      color: "var(--z-warning, var(--z-fg-secondary))",
    },
  },
});

const PerkControls = styled("span", {
  base: { display: "inline-flex", alignItems: "center", gap: "4px" },
});

const PerkProblem = styled("p", {
  base: {
    margin: 0,
    padding: "0 16px 12px",
    fontSize: "13px",
    color: "var(--z-danger)",
  },
});

const Progress = styled("div", {
  base: {
    height: "6px",
    marginInline: "16px",
    marginBlockEnd: "16px",
    borderRadius: "999px",
    overflow: "hidden",
    background: "color-mix(in srgb, var(--z-fg-primary) 8%, transparent)",
    "& i": {
      display: "block",
      height: "100%",
      borderRadius: "inherit",
      background: "var(--z-wings, var(--z-accent))",
    },
  },
});

const Perks = styled("ul", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
    gap: "12px 16px",
    margin: 0,
    padding: "16px",
    listStyle: "none",
    fontSize: "14px",
    color: "var(--z-fg-primary)",
    "& li": { display: "flex", alignItems: "center", gap: "8px" },
    "&[data-unlocked=false]": { color: "var(--z-fg-secondary)" },
  },
});
