import { For, Show, createResource, createSignal, onMount } from "solid-js";

import { Plural, Trans, useLingui } from "@lingui/solid/macro";
import { isolate } from "@revolt/common/lib/isolate";

import { useClient } from "@revolt/client";
import {
  type OrderProduct,
  billingApi,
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
  nextTeamLevel,
  readTeamPerks,
  teamApi,
  teamFileUrl,
  teamLimits,
} from "@revolt/client/teams";
import { Dialog, DialogProps } from "@revolt/ui";
import { TeamAvatar } from "@revolt/ui/components/features/profiles/TeamAvatar";
import { useTeamPerkLines } from "@revolt/ui/components/features/profiles/teamPerkList";
import { DrawnFeather } from "@revolt/ui/icons/DrawnFeather";
import { FeatherIcon } from "@revolt/ui/icons/FeatherIcon";
import { Icon } from "@revolt/ui/icons/Icon";
import { FeatherField, WaveEdge } from "@revolt/ui/icons/PremiumArt";

import { useModals } from "..";
import { Modals } from "../types";

import { useStartPurchase } from "./billingCheckout";
import { useBillingError } from "./billingErrors";
import { PaymentMethodPicker, usePaymentMethod } from "./PaymentMethodPicker";
import {
  Close,
  Content,
  Divider,
  ErrorLine,
  FeatherFlight,
  GiveButton,
  GiveWrap,
  Glow,
  Hero,
  HeroSub,
  HeroTitle,
  IconFrame,
  LevelCard,
  LevelFan,
  LevelHead,
  LevelName,
  LevelSeal,
  Levels,
  Marker,
  Mine,
  MiniBar,
  Note,
  Tally,
  TextButton,
  Track,
  TrackFill,
  WaveLine,
} from "./SuperchargeServer";

/**
 * Wings for a team (proposal 0008): any member gives the team Wings, the
 * same way members give a server Wings, and the team levels up: the tag
 * and its badge, then the banner, the tag colour and the animated logo,
 * then the "Recruiting now" highlight. The server window's look and parts.
 */
export function SuperchargeTeamModal(
  props: DialogProps & Modals & { type: "supercharge_team" },
) {
  const { t, i18n } = useLingui();
  const client = useClient();
  const { openModal } = useModals();
  const describe = useBillingError();
  const startPurchase = useStartPurchase();
  const pay = usePaymentMethod();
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

  const plans = () => billingPlans();
  const price = () =>
    formatPrice(
      plans()?.supercharge_price ?? 0,
      plans()?.currency ?? "",
      i18n().locale,
    );
  const levels = () => perks()?.levels ?? [];
  const count = () => perks()?.wings ?? props.team.wings ?? 0;
  const level = () => perks()?.level ?? props.team.level ?? 0;
  const top = () => levels().at(-1)?.wings ?? 1;
  const next = () => (perks() ? nextTeamLevel(perks()!) : undefined);
  const ring = () => {
    const goal = next()?.wings;
    if (!goal) return 100;
    const from =
      levels()
        .filter((entry) => entry.wings <= count())
        .at(-1)?.wings ?? 0;
    return Math.round(((count() - from) / Math.max(1, goal - from)) * 100);
  };

  // your Wings: the ones on this team, and a free one not placed yet
  type Placed = { _id: string; server_id?: string | null; team_id?: string };
  const mine = () => (billingOverview()?.supercharges ?? []) as Placed[];
  const mineHere = () =>
    mine().filter((item) => item.team_id === props.team._id);
  const unplaced = () =>
    mine().filter((item) => !item.server_id && !item.team_id);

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

  const [flight, setFlight] = createSignal(0);
  const celebrate = () => setFlight((n) => n + 1);

  const give = () =>
    run(async () =>
      unplaced().length
        ? (storeOverview(
            await billingApi.supercharge(client(), {
              team: props.team._id,
              supercharge: unplaced()[0]._id,
            }),
          ),
          celebrate())
        : startPurchase(
            client(),
            {
              type: "Supercharge",
              team: props.team._id,
            } as unknown as OrderProduct,
            newOrderKey(),
            pay.method(),
            pay.consent(),
          ).then((result) => {
            if (result === "checkout") props.onClose();
            else celebrate();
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

  return (
    <Dialog
      tone="premium"
      iconName="feather"
      show={props.show}
      onClose={props.onClose}
      width={660}
      bare
    >
      <Hero data-level={level()}>
        <Glow aria-hidden="true" />
        <FeatherField tone="gold" drift />
        <Close type="button" aria-label={t`Close`} onClick={props.onClose}>
          <Icon name="x" size={18} />
        </Close>

        <IconFrame data-level={level()} style={{ "--ring": `${ring()}%` }}>
          <TeamAvatar
            team={props.team}
            size={60}
            colourAllowed={limits().tag_colour}
            url={teamFileUrl(
              client().configuration?.features.autumn.url,
              props.team.logo,
              "icons",
            )}
          />
          <Show when={level()}>
            <LevelSeal aria-hidden="true">
              <FeatherIcon size={14} tone="plain" />
              {level()}
            </LevelSeal>
          </Show>
        </IconFrame>

        <HeroTitle>
          <Trans>Wings for {isolate(props.team.name)}</Trans>
        </HeroTitle>
        <HeroSub>
          <Show
            when={level()}
            fallback={
              <Trans>Members give the team Wings to level it up.</Trans>
            }
          >
            <Trans>Team level {level()} unlocked</Trans>
          </Show>
        </HeroSub>

        <Track>
          <TrackFill
            style={{ width: `${Math.min(100, (count() / top()) * 100)}%` }}
          />
          <For each={levels()}>
            {(entry) => (
              <Marker
                data-reached={count() >= entry.wings}
                style={{
                  "inset-inline-start": `${(entry.wings / top()) * 100}%`,
                }}
              >
                <i data-count={entry.level}>
                  <For each={Array.from({ length: entry.level })}>
                    {() => <DrawnFeather tone="gold" size={38} />}
                  </For>
                </i>
                <span>
                  <Trans>Level {entry.level}</Trans>
                </span>
              </Marker>
            )}
          </For>
        </Track>

        <Tally>
          <strong>
            {(() => {
              const wings = count();
              return <Plural value={wings} one="# Wing" other="# Wings" />;
            })()}
          </strong>
          <Show
            when={next()}
            fallback={
              <em>
                <Trans>Highest level!</Trans>
              </em>
            }
          >
            <span>
              <Trans>
                {next()!.wings - count()} more for Level {next()!.level}
              </Trans>
            </span>
          </Show>
        </Tally>
        <WaveEdge fill="var(--z-bg-raised)" />
      </Hero>

      <Content>
        <Show when={error()}>
          <ErrorLine role="alert">
            <Icon name="warning-circle" size={16} />
            {error()}
          </ErrorLine>
        </Show>

        <Show when={!unplaced().length && checkoutAvailable()}>
          <PaymentMethodPicker choice={pay} disabled={pending()} />
        </Show>
        <GiveWrap>
          <Show when={flight()} keyed>
            {(_count) => <FeatherFlight />}
          </Show>
          <GiveButton
            type="button"
            data-testid="team-give-wing"
            disabled={pending() || (!unplaced().length && !checkoutAvailable())}
            title={
              !unplaced().length && !checkoutAvailable()
                ? t`Purchases aren't open yet.`
                : undefined
            }
            onClick={() => void give()}
          >
            <FeatherIcon size={18} tone="plain" />
            <Show
              when={unplaced().length}
              fallback={
                <>
                  <span>
                    <Trans>Give a Wing</Trans>
                  </span>
                  <Divider aria-hidden="true" />
                  <small>{t`${price()}/month`}</small>
                </>
              }
            >
              <span>
                <Trans>Give your free Wing</Trans>
              </span>
            </Show>
          </GiveButton>
        </GiveWrap>
        <Show when={!unplaced().length}>
          <Note>
            <Trans>
              {price()} a month, renews automatically until you cancel. Cancel
              any time in Settings, Subscriptions.
            </Trans>
          </Note>
        </Show>

        <Show when={mineHere().length}>
          <Mine>
            <DrawnFeather tone="gold" size={20} />
            <span>
              <Trans>You gave this team ×{mineHere().length}</Trans>
            </span>
            <TextButton
              type="button"
              disabled={pending()}
              data-testid="team-take-wing"
              onClick={() => void takeBack()}
            >
              <Trans>Take one back</Trans>
            </TextButton>
          </Mine>
        </Show>

        <Show when={!plusActive()}>
          <TextButton
            type="button"
            onClick={() => {
              props.onClose();
              openModal({
                type: "settings",
                config: "user",
                context: { page: "plus" },
              });
            }}
          >
            <Trans>Feather comes with a free Wing</Trans>
          </TextButton>
        </Show>

        <Levels>
          <For each={levels()}>
            {(entry) => {
              const unlocked = () => level() >= entry.level;
              return (
                <LevelCard data-unlocked={unlocked()}>
                  <LevelHead>
                    <LevelFan aria-hidden="true" data-count={entry.level}>
                      <For each={Array.from({ length: entry.level })}>
                        {() => <DrawnFeather tone="gold" size={36} />}
                      </For>
                    </LevelFan>
                    <LevelName>
                      <strong>
                        <Trans>Level {entry.level}</Trans>
                      </strong>
                      <Show
                        when={unlocked()}
                        fallback={
                          <>
                            <span>
                              <Trans>
                                {Math.max(0, entry.wings - count())} more to
                                unlock
                              </Trans>
                            </span>
                            <MiniBar>
                              <i
                                style={{
                                  width: `${Math.min(100, (count() / entry.wings) * 100)}%`,
                                }}
                              />
                            </MiniBar>
                          </>
                        }
                      >
                        <em>
                          <Icon name="check" size={12} />
                          <Trans>Unlocked</Trans>
                        </em>
                      </Show>
                    </LevelName>
                  </LevelHead>
                  <WaveLine>
                    <WaveEdge
                      fill="transparent"
                      height={12}
                      line={unlocked() ? 0.95 : 0.22}
                    />
                  </WaveLine>
                  <ul>
                    <For each={perkLines(entry.limits)}>
                      {(perk) => (
                        <li data-off={!!perk.off}>
                          <Icon name={perk.icon} size={18} />
                          <div>
                            <bdi>{perk.value}</bdi>
                            <small>{perk.label}</small>
                          </div>
                        </li>
                      )}
                    </For>
                  </ul>
                </LevelCard>
              );
            }}
          </For>
        </Levels>
      </Content>
    </Dialog>
  );
}
