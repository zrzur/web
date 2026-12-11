import {
  For,
  Match,
  Show,
  Switch,
  createResource,
  createSignal,
  onMount,
} from "solid-js";

import { Plural, Trans, useLingui } from "@lingui/solid/macro";
import { isolate } from "@revolt/common/lib/isolate";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import {
  billingApi,
  billingAvailable,
  billingOverview,
  billingPlans,
  checkoutAvailable,
  formatPrice,
  newOrderKey,
  plusActive,
  refreshBilling,
  storeOverview,
} from "@revolt/client/billing";
import {
  type TeamPerks,
  levelFromHome,
  nextTeamLevel,
  readTeamPerks,
  teamApi,
  teamFileUrl,
  teamLimits,
} from "@revolt/client/teams";
import { Button, Dialog, DialogProps } from "@revolt/ui";
import { TeamAvatar } from "@revolt/ui/components/features/profiles/TeamAvatar";
import { useTeamPerkLines } from "@revolt/ui/components/features/profiles/teamPerkList";
import { Icon } from "@revolt/ui/icons/Icon";

import { useModals } from "..";
import { Modals } from "../types";

import { PaymentMethodPicker, usePaymentMethod } from "./PaymentMethodPicker";
import { VatNote } from "./VatNote";
import { useStartPurchase } from "./billingCheckout";
import { useBillingError } from "./billingErrors";
import { giveBlocked } from "./wingsGive";

/**
 * Wings for a team (proposal 0008): the app's own window with one gold
 * accent (the progress). A free one is placed, or one of yours moves here
 * from a server or another team (POST /billing/supercharges); with none to
 * give, one is bought for the team right here. Then what it unlocks.
 */
export function SuperchargeTeamModal(
  props: DialogProps & Modals & { type: "supercharge_team" },
) {
  const { t, i18n } = useLingui();
  const client = useClient();
  const startPurchase = useStartPurchase();
  const pay = usePaymentMethod();
  const { openModal } = useModals();
  const describe = useBillingError();
  const perkLines = useTeamPerkLines();
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal<string>();

  onMount(() => {
    if (!billingPlans() || !billingOverview()) refreshBilling(client());
  });

  const [perks, { refetch }] = createResource<TeamPerks>(() =>
    teamApi(client())
      .perks(props.team._id)
      .catch(() =>
        // an older server: what the team itself says
        readTeamPerks({
          level: props.team.level ?? 0,
          wings: props.team.wings ?? 0,
        }),
      ),
  );

  const levels = () => perks()?.levels ?? [];
  const count = () => perks()?.wings ?? props.team.wings ?? 0;
  const level = () => perks()?.level ?? props.team.level ?? 0;
  // the level comes from the home server (a team follows its home server)
  const home = () =>
    levelFromHome(perks()) ? props.team.home?.name : undefined;
  const next = () => (perks() ? nextTeamLevel(perks()!) : undefined);
  const progress = () => {
    const goal = next()?.wings;
    return goal ? Math.min(100, (count() / goal) * 100) : 100;
  };

  // your Wings: the ones on this team, a free one, the ones elsewhere
  type Placed = { _id: string; server_id?: string | null; team_id?: string };
  const mine = () => (billingOverview()?.supercharges ?? []) as Placed[];
  const mineHere = () =>
    mine().filter((item) => item.team_id === props.team._id);
  const unplaced = () =>
    mine().filter((item) => !item.server_id && !item.team_id);
  const elsewhere = () =>
    mine().filter(
      (item) =>
        (item.server_id || item.team_id) && item.team_id !== props.team._id,
    );
  const pick = () => unplaced()[0] ?? elsewhere()[0];

  async function run(action: () => Promise<unknown>) {
    setPending(true);
    setError(undefined);
    try {
      await action();
      await refetch();
      props.onChanged?.();
    } catch (err) {
      setError(describe(err));
    } finally {
      setPending(false);
    }
  }

  const give = () =>
    run(async () => {
      const wing = pick();
      if (!wing) return;
      storeOverview(
        await billingApi.supercharge(client(), {
          team: props.team._id,
          supercharge: wing._id,
        }),
      );
    });

  // none of yours to give: buy one, and it goes to this team
  const price = () =>
    formatPrice(
      billingPlans()?.supercharge_price ?? 0,
      billingPlans()?.currency ?? "",
      i18n().locale,
    );
  const buy = () =>
    run(() =>
      startPurchase(
        client(),
        {
          type: "Supercharge",
          server: "",
          team: props.team._id,
        } as unknown as Parameters<typeof startPurchase>[1],
        newOrderKey(),
        pay.method(),
        pay.consent(),
      ).then((result) => {
        if (result === "checkout") props.onClose();
      }),
    );

  const takeBack = () =>
    run(async () =>
      storeOverview(
        await billingApi.editSupercharge(client(), mineHere()[0]._id, {
          unplace: true,
        }),
      ),
    );

  const limits = () => teamLimits({ ...props.team, level: level() });
  // one step (the default: 2 Wings for everything): on or off, no numbers
  const single = () => levels().length < 2;

  return (
    <Dialog
      show={props.show}
      onClose={props.onClose}
      size="md"
      showClose
      title={<Trans>Wings for {isolate(props.team.name)}</Trans>}
      error={error()}
      actions={[
        { text: <Trans>Close</Trans>, variant: "text" },
        // a Feather to give: the main action, at full accent; without Plus
        // the way to one while the store is open (the Plus page is empty
        // while it is closed); else only the note
        // a free Wing: the main action; one of yours on a server or another
        // team: moving it is the quiet choice beside buying a new one
        ...(unplaced().length
          ? [
              {
                text: <Trans>Give your free Wing</Trans>,
                isLoading: pending(),
                onClick: () => {
                  void give();
                  return false;
                },
              },
            ]
          : elsewhere().length
            ? [
                {
                  text: <Trans>Move wing</Trans>,
                  variant: "secondary" as const,
                  isLoading: pending(),
                  onClick: () => {
                    void give();
                    return false;
                  },
                },
              ]
            : []),
      ]}
    >
      <Body data-testid="team-wings-window">
        <Head>
          <TeamAvatar
            team={props.team}
            size={48}
            colourAllowed={limits().tag_colour}
            url={teamFileUrl(
              client().configuration?.features.autumn.url,
              props.team.logo,
              "icons",
            )}
          />
          <div>
            <strong data-testid="team-wings-level">
              <Show
                when={single()}
                fallback={
                  <Show when={level()} fallback={<Trans>No level yet</Trans>}>
                    <Trans>Team level {level()}</Trans>
                  </Show>
                }
              >
                <Show
                  when={level()}
                  fallback={<Trans>Team features off</Trans>}
                >
                  <Trans>Team features on</Trans>
                </Show>
              </Show>
              <Show when={home()}>
                {" · "}
                <span data-testid="team-wings-home" title={t`Home server`}>
                  <bdi>{home()}</bdi>
                </span>
              </Show>
            </strong>
            <span>
              <Plural value={count()} one="# Wing" other="# Wings" />
              <Show
                when={next()}
                fallback={
                  <>
                    {" · "}
                    <Show
                      when={single()}
                      fallback={<Trans>highest level reached</Trans>}
                    >
                      <Trans>everything is on</Trans>
                    </Show>
                  </>
                }
              >
                {" · "}
                <Show
                  when={single()}
                  fallback={
                    <Trans>
                      {Math.max(0, next()!.wings - count())} more to level{" "}
                      {next()!.level}
                    </Trans>
                  }
                >
                  <Plural
                    value={Math.max(0, next()!.wings - count())}
                    one="# more turns them on"
                    other="# more turn them on"
                  />
                </Show>
              </Show>
            </span>
          </div>
        </Head>
        <Bar aria-hidden="true">
          <i style={{ width: `${progress()}%` }} />
        </Bar>

        <Show when={!unplaced().length}>
          <Switch
            fallback={
              <Hint data-testid="team-wings-how">
                <Trans>Feathers come with Zrzur Plus, which opens soon.</Trans>
              </Hint>
            }
          >
            <Match when={billingAvailable()}>
              <Buy data-testid="team-wings-buy">
                <Show when={checkoutAvailable()}>
                  <PaymentMethodPicker choice={pay} disabled={pending()} />
                </Show>
                <Button
                  variant="filled"
                  data-testid="team-wings-buy-button"
                  isDisabled={giveBlocked({
                    pending: pending(),
                    unplaced: 0,
                    checkoutOpen: checkoutAvailable(),
                    consent: pay.consent(),
                    plansLoaded: !!billingPlans(),
                  })}
                  onPress={() => void buy()}
                >
                  <Icon name="feather" size={16} />
                  <Trans>Buy a Wing for this team</Trans>
                  <Show when={billingPlans()}>
                    <small>{t`${price()}/month`}</small>
                  </Show>
                </Button>
                <Show when={billingPlans() && !checkoutAvailable()}>
                  <Hint>{t`Purchases aren't open yet.`}</Hint>
                </Show>
                <Show when={billingPlans()}>
                  <Hint>
                    <Trans>
                      {price()} a month, renews automatically until you cancel.
                      Cancel any time in Settings, Subscriptions.
                    </Trans>
                    <VatNote />
                  </Hint>
                </Show>
                <Show when={!plusActive()}>
                  <Hint>
                    <Trans>Zrzur Plus comes with a free Wing.</Trans>{" "}
                    <PlusLink
                      type="button"
                      data-testid="team-wings-plus"
                      onClick={() =>
                        openModal({
                          type: "settings",
                          config: "user",
                          context: { page: "plus" },
                        })
                      }
                    >
                      <Trans>Get Plus</Trans>
                    </PlusLink>
                  </Hint>
                </Show>
              </Buy>
            </Match>
          </Switch>
        </Show>

        <Show when={mineHere().length}>
          <Mine>
            <Icon name="feather" size={16} />
            <span>
              <Trans>You gave this team ×{mineHere().length}</Trans>
            </span>
            <Button
              size="sm"
              variant="text"
              isDisabled={pending()}
              data-testid="team-take-wing"
              onPress={() => void takeBack()}
            >
              <Trans>Take one back</Trans>
            </Button>
          </Mine>
        </Show>

        <Levels>
          <For each={levels()}>
            {(entry) => (
              <li data-unlocked={level() >= entry.level}>
                <div>
                  <strong>
                    <Show
                      when={single()}
                      fallback={<Trans>Level {entry.level}</Trans>}
                    >
                      <Trans>Team features</Trans>
                    </Show>
                  </strong>
                  <small>
                    <Show
                      when={level() >= entry.level}
                      fallback={
                        <Plural
                          value={entry.wings}
                          one="From # Wing"
                          other="From # Wings"
                        />
                      }
                    >
                      <Icon name="check" size={12} />
                      <Trans>Unlocked</Trans>
                    </Show>
                  </small>
                </div>
                <p>
                  {perkLines(entry.limits)
                    .filter((line) => !line.off)
                    .map((line) => line.short)
                    .join(t`, `)}
                </p>
              </li>
            )}
          </For>
        </Levels>
      </Body>
    </Dialog>
  );
}

const Body = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "12px" },
});

const Head = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    "& > div": { display: "flex", flexDirection: "column", gap: "2px" },
    "& strong": { fontSize: "15px", fontWeight: 650 },
    "& span": {
      fontSize: "13px",
      color: "var(--z-fg-secondary)",
      fontVariantNumeric: "tabular-nums",
    },
  },
});

/** The one gold accent: how far the next level is */
const Bar = styled("div", {
  base: {
    height: "6px",
    borderRadius: "999px",
    overflow: "hidden",
    background: "color-mix(in srgb, var(--z-fg-primary) 8%, transparent)",
    "& i": {
      display: "block",
      height: "100%",
      borderRadius: "inherit",
      background: "var(--z-premium-fill)",
    },
  },
});

const Hint = styled("p", {
  base: {
    margin: 0,
    fontSize: "13px",
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
  },
});

/** Buying a Wing for the team: how to pay, the button, the terms */
const Buy = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    padding: "14px",
    borderRadius: "var(--z-radius, 10px)",
    background: "color-mix(in srgb, var(--z-fg-primary) 4%, transparent)",
    "& > button": { justifyContent: "center" },
    "& > button small": { opacity: 0.85, fontWeight: 500 },
  },
});

const PlusLink = styled("button", {
  base: {
    padding: 0,
    border: "none",
    background: "none",
    font: "inherit",
    fontWeight: 600,
    color: "var(--z-accent-ink, var(--z-accent))",
    cursor: "pointer",
    _hover: { textDecoration: "underline" },
  },
});

const Mine = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    fontSize: "13px",
    "--z-icon-color": "var(--z-fg-secondary)",
    "& span": { flex: 1 },
  },
});

const Levels = styled("ul", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    margin: 0,
    padding: 0,
    listStyle: "none",
    "& li": {
      display: "flex",
      flexDirection: "column",
      gap: "4px",
      padding: "12px",
      borderRadius: "var(--z-radius, 10px)",
      border: "1px solid var(--z-border-strong)",
    },
    "& li > div": {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "8px",
    },
    "& strong": { fontSize: "14px", fontWeight: 650 },
    "& small": {
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      fontSize: "12px",
      color: "var(--z-fg-muted)",
    },
    "& li[data-unlocked=true] small": {
      color: "var(--z-status-success)",
      "--z-icon-color": "var(--z-status-success)",
    },
    "& p": {
      margin: 0,
      fontSize: "13px",
      lineHeight: "20px",
      color: "var(--z-fg-secondary)",
    },
  },
});
