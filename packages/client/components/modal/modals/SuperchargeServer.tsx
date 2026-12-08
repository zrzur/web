import {
  For,
  Show,
  createEffect,
  createResource,
  createSignal,
  onMount,
} from "solid-js";

import { Plural, Trans, useLingui } from "@lingui/solid/macro";
import { isolate } from "@revolt/common/lib/isolate";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import {
  ServerSuperchargeInfo,
  billingApi,
  billingAvailable,
  billingOverview,
  billingPlans,
  checkoutAvailable,
  formatMegabytes,
  formatPrice,
  newOrderKey,
  nextLevel,
  plusActive,
  refreshBilling,
  storeOverview,
} from "@revolt/client/billing";
import { Avatar, Dialog, DialogProps } from "@revolt/ui";
import { DrawnFeather } from "@revolt/ui/icons/DrawnFeather";
import { FeatherIcon } from "@revolt/ui/icons/FeatherIcon";
import { Icon } from "@revolt/ui/icons/Icon";
import { FeatherField, WaveEdge } from "@revolt/ui/icons/PremiumArt";

import { useModals } from "..";
import { Modals } from "../types";

import { useStartPurchase } from "./billingCheckout";
import { useBillingError } from "./billingErrors";
import { PaymentMethodPicker, usePaymentMethod } from "./PaymentMethodPicker";
import { VatNote } from "./VatNote";
import { giveBlocked } from "./wingsGive";

/**
 * Server feathers: members give a server feathers and it levels up for
 * everyone. Shows the level, what each level unlocks, who gave feathers,
 * and giving (or taking back) your own.
 */
export function SuperchargeServerModal(
  props: DialogProps & Modals & { type: "supercharge_server" },
) {
  const { t, i18n } = useLingui();
  const client = useClient();
  const { openModal } = useModals();
  const describe = useBillingError();
  const startPurchase = useStartPurchase();
  const pay = usePaymentMethod();
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal<string>();

  const [info, { refetch }] = createResource<ServerSuperchargeInfo>(() =>
    billingApi.server(client(), props.server.id),
  );
  /** the server's Wings, or nothing while loading or when that failed */
  const data = () => (info.error ? undefined : info());

  // the plans (price, levels) normally load with the app; if they didn't,
  // ask once more, and say so when they still aren't there
  const [plansTried, setPlansTried] = createSignal(!!billingPlans());
  const loadPlans = () =>
    refreshBilling(client()).finally(() => setPlansTried(true));
  onMount(() => {
    if (!billingPlans()) void loadPlans();
  });
  const loadFailed = () => !!info.error || (plansTried() && !billingPlans());
  const retry = () => {
    if (info.error) void refetch();
    if (!billingPlans()) void loadPlans();
  };

  // supporters we haven't seen yet are fetched, so nobody shows as unknown
  createEffect(() => {
    for (const entry of data()?.superchargers ?? []) {
      if (!client().users.get(entry.user_id)) {
        client()
          .users.fetch(entry.user_id)
          .catch(() => undefined);
      }
    }
  });

  const plans = () => billingPlans();
  const levels = () => plans()?.levels ?? [];
  const locale = () => i18n().locale;
  const price = () =>
    formatPrice(
      plans()?.supercharge_price ?? 0,
      plans()?.currency ?? "",
      locale(),
    );

  // the server object updates live; the info call fills in who
  const count = () => props.server.supercharge?.count ?? data()?.count ?? 0;
  const level = () => props.server.supercharge?.level ?? data()?.level ?? 0;
  const top = () => levels().at(-1)?.supercharges ?? 1;
  const next = () => nextLevel(count());
  // how far to the next level, for the ring round the server's icon
  const ring = () => {
    const goal = next()?.supercharges;
    if (!goal) return 100;
    const from =
      levels()
        .filter((entry) => entry.supercharges <= count())
        .at(-1)?.supercharges ?? 0;
    return Math.round(((count() - from) / Math.max(1, goal - from)) * 100);
  };

  const mine = () => billingOverview()?.supercharges ?? [];
  const mineHere = () =>
    mine().filter((item) => item.server_id === props.server.id);
  const unplaced = () => mine().filter((item) => !item.server_id);
  // a Wing of your own not on a server: the free one from Feather, or a
  // bought one taken off another server
  const freeWing = () => (unplaced()[0]?.source as string) === "Plus";
  /** giving means buying one: it needs the store and the start-now box */
  const buying = () => !unplaced().length;

  async function run(action: () => Promise<unknown>) {
    setPending(true);
    setError(undefined);
    try {
      await action();
      await refetch();
    } catch (err) {
      setError(describe(err));
    } finally {
      setPending(false);
    }
  }

  // given: a few of Zrzur's feathers fly up from the button
  const [flight, setFlight] = createSignal(0);
  const celebrate = () => setFlight((n) => n + 1);

  // a free one (from Plus) is given; otherwise one is bought
  const give = () =>
    run(async () =>
      unplaced().length
        ? (storeOverview(
            await billingApi.supercharge(client(), {
              server: props.server.id,
              supercharge: unplaced()[0]._id,
            }),
          ),
          celebrate())
        : startPurchase(
            client(),
            { type: "Supercharge", server: props.server.id },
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

  // once, when the window opens: a light runs along the gold of the track
  const sheen = (element: HTMLElement) => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const rtl = getComputedStyle(document.documentElement).direction === "rtl";
    requestAnimationFrame(() =>
      element.animate?.(
        [
          { transform: `translateX(${rtl ? 120 : -120}%)` },
          { transform: `translateX(${rtl ? -120 : 120}%)` },
        ],
        { duration: 1400, delay: 350, easing: "ease-out", fill: "forwards" },
      ),
    );
  };

  // older servers don't send the soundboard size: 8 sounds, 8 more a level
  const sounds = (entry: { level: number; soundboard_sounds?: number }) =>
    entry.soundboard_sounds ?? 8 * (entry.level + 1);
  const freeSounds = () =>
    (plans() as { free_soundboard_sounds?: number } | undefined)
      ?.free_soundboard_sounds || 8;
  const stream = (resolution: number[], fps: number) =>
    `${resolution[1]}p${fps}`;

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
          <Avatar
            size={60}
            src={props.server.iconURL}
            fallback={props.server.name}
            shape="rounded-square"
          />
          <Show when={level()}>
            <LevelSeal aria-hidden="true">
              <FeatherIcon size={14} tone="plain" />
              {level()}
            </LevelSeal>
          </Show>
        </IconFrame>

        <HeroTitle>
          <Trans>Wings for {isolate(props.server.name)}</Trans>
        </HeroTitle>
        <Show when={level()}>
          <HeroSub>
            <Trans>Level {level()} unlocked for everyone here</Trans>
          </HeroSub>
        </Show>

        <Track>
          <TrackFill
            style={{ width: `${Math.min(100, (count() / top()) * 100)}%` }}
          >
            <i ref={sheen} aria-hidden="true" />
          </TrackFill>
          <For each={levels()}>
            {(entry) => (
              <Marker
                data-reached={count() >= entry.supercharges}
                style={{
                  "inset-inline-start": `${(entry.supercharges / top()) * 100}%`,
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
              const feathers = count();
              return (
                <Plural value={feathers} one="# Feather" other="# Feathers" />
              );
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
                {next()!.supercharges - count()} more for Level {next()!.level}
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
        <Show when={loadFailed()}>
          <ErrorLine role="alert">
            <Icon name="warning-circle" size={16} />
            <span>
              <Trans>Wings for this server couldn't be loaded.</Trans>
            </span>
            <TextButton type="button" disabled={info.loading} onClick={retry}>
              <Trans>Try again</Trans>
            </TextButton>
          </ErrorLine>
        </Show>

        <Show
          when={unplaced().length || billingAvailable()}
          fallback={
            // the store is closed: no dead button, no price, one calm line
            <Note data-testid="server-wings-soon">
              <Trans>Feathers come with Zrzur Plus, which opens soon.</Trans>
            </Note>
          }
        >
          {/* a free Wing needs no payment */}
          <Show when={!unplaced().length && checkoutAvailable()}>
            <PaymentMethodPicker choice={pay} disabled={pending()} />
          </Show>
          <GiveWrap>
            <Show when={flight()} keyed>
              {(_count) => <FeatherFlight />}
            </Show>
            <GiveButton
              type="button"
              disabled={giveBlocked({
                pending: pending(),
                unplaced: unplaced().length,
                checkoutOpen: checkoutAvailable(),
                consent: pay.consent(),
                plansLoaded: !!billingPlans(),
              })}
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
                  <Show
                    when={freeWing()}
                    fallback={<Trans>Give your Wing</Trans>}
                  >
                    <Trans>Give your free Wing</Trans>
                  </Show>
                </span>
              </Show>
            </GiveButton>
          </GiveWrap>
          <Show when={buying() && billingPlans() && !checkoutAvailable()}>
            <Note data-closed>{t`Purchases aren't open yet.`}</Note>
          </Show>
          <Show when={buying() && billingPlans()}>
            <Note>
              <Trans>
                {price()} a month, renews automatically until you cancel. Cancel
                any time in Settings, Subscriptions.
              </Trans>
              <VatNote />
            </Note>
          </Show>
        </Show>

        <Show when={mineHere().length}>
          <Mine>
            <DrawnFeather tone="gold" size={20} />
            <span>
              <Trans>You gave this server ×{mineHere().length}</Trans>
            </span>
            <TextButton
              type="button"
              disabled={pending()}
              onClick={() => void takeBack()}
            >
              <Trans>Take one back</Trans>
            </TextButton>
          </Mine>
        </Show>

        <Show when={!plusActive() && billingAvailable()}>
          <Upsell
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
            <Icon name="sparkle" size={16} />
            <span>
              <Trans>Feather comes with a free Wing</Trans>
            </span>
            <Icon name="caret-right" size={14} />
          </Upsell>
        </Show>

        <FreeLine>
          <span>
            <Trans>Without Feathers</Trans>
          </span>
          <bdi>
            {plans()?.free_server_emoji ?? 50} <Trans>Emoji</Trans>
          </bdi>
          <bdi>
            {freeSounds()} <Trans>Sounds</Trans>
          </bdi>
          <Show when={plans()?.free}>
            <bdi>{formatMegabytes(plans()!.free.attachments, locale())}</bdi>
            <bdi>
              {stream(
                plans()!.free.video_resolution,
                plans()!.free.video_framerate,
              )}
            </bdi>
          </Show>
        </FreeLine>

        <Levels>
          <For each={levels()}>
            {(entry) => {
              const unlocked = () => level() >= entry.level;
              const perks = () => [
                {
                  icon: "smiley" as const,
                  value: String(entry.server_emoji),
                  label: t`Emoji`,
                },
                {
                  icon: "music-note" as const,
                  value: String(sounds(entry)),
                  label: t`Sounds`,
                },
                {
                  icon: "upload-simple" as const,
                  value: formatMegabytes(entry.attachments, locale()),
                  label: t`Uploads`,
                },
                {
                  icon: "monitor-arrow-up" as const,
                  value: stream(entry.video_resolution, entry.video_framerate),
                  label: t`Screen share`,
                },
                {
                  icon: "speaker-high" as const,
                  value: `${Math.round(entry.voice_bitrate / 1000)} kbps`,
                  label: t`Voice quality`,
                },
                {
                  icon: "link" as const,
                  value: entry.vanity_invite ? "zrzur.cc" : "–",
                  label: t`Invite link`,
                  off: !entry.vanity_invite,
                },
              ];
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
                                {Math.max(0, entry.supercharges - count())} more
                                to unlock
                              </Trans>
                            </span>
                            <MiniBar>
                              <i
                                style={{
                                  width: `${Math.min(100, (count() / entry.supercharges) * 100)}%`,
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
                  {/* the head is cut along the wave, so the card shows
                      through below it; only the white line is drawn */}
                  <WaveLine>
                    <WaveEdge
                      fill="transparent"
                      height={12}
                      line={unlocked() ? 0.95 : 0.22}
                    />
                  </WaveLine>
                  <ul>
                    <For each={perks()}>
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

        <Show when={data()?.superchargers.length}>
          <People>
            <PeopleTitle>
              <Trans>Gave Wings</Trans>
            </PeopleTitle>
            <PeopleList>
              <For each={data()!.superchargers}>
                {(entry) => {
                  const user = () => client().users.get(entry.user_id);
                  return (
                    <Person>
                      <Avatar
                        src={user()?.animatedAvatarURL}
                        fallback={user()?.displayName ?? "…"}
                        size={24}
                      />
                      <span>{user()?.displayName ?? "…"}</span>
                      <Show when={entry.count > 1}>
                        <small>×{entry.count}</small>
                      </Show>
                    </Person>
                  );
                }}
              </For>
            </PeopleList>
          </People>
        </Show>
      </Content>
    </Dialog>
  );
}

const WINGS = "var(--z-wings)";
const GIVE_GRADIENT = "var(--z-wings-gradient)";

const Hero = styled("div", {
  base: {
    flexShrink: 0,
    position: "relative",
    isolation: "isolate",
    overflow: "hidden",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    textAlign: "center",
    gap: "6px",
    padding: "24px 24px 48px",
    color: "#fff",
    background: "var(--z-wings-hero)",
  },
});

/** soft light from above */
const Glow = styled("div", {
  base: {
    position: "absolute",
    inset: 0,
    zIndex: -1,
    background:
      "radial-gradient(60% 55% at 50% 0%, rgb(255 255 255 / 45%), transparent 70%), radial-gradient(40% 40% at 100% 100%, rgb(255 255 255 / 35%), transparent 70%), radial-gradient(35% 45% at 0% 90%, color-mix(in srgb, var(--z-wings-deep) 30%, transparent), transparent 70%)",
  },
});

const Close = styled("button", {
  base: {
    position: "absolute",
    top: "12px",
    insetInlineEnd: "12px",
    width: "32px",
    height: "32px",
    display: "grid",
    placeItems: "center",
    border: "none",
    borderRadius: "8px",
    background: "rgb(0 0 0 / 18%)",
    color: "#fff",
    cursor: "pointer",
    "&:hover": { background: "rgb(0 0 0 / 30%)" },
  },
});

const IconFrame = styled("div", {
  base: {
    position: "relative",
    padding: "4px",
    borderRadius: "24px",
    // a gold ring that fills on the way to the next level
    background:
      "conic-gradient(var(--z-wings) var(--ring, 0%), rgb(255 255 255 / 14%) 0)",
    transition: "--ring .8s ease",
    boxShadow: "0 10px 30px rgb(0 0 0 / 45%), 0 0 0 1px rgb(255 255 255 / 25%)",
    marginBottom: "6px",
    "&:not([data-level='0'])": {
      background:
        "conic-gradient(var(--z-wings) var(--ring, 0%), rgb(255 255 255 / 22%) 0)",
      boxShadow:
        "0 10px 34px color-mix(in srgb, var(--z-wings) 45%, transparent), 0 0 0 1px rgb(255 255 255 / 30%)",
    },
  },
});

const LevelSeal = styled("span", {
  base: {
    position: "absolute",
    bottom: "-8px",
    insetInlineEnd: "-10px",
    display: "inline-flex",
    alignItems: "center",
    gap: "2px",
    padding: "2px 8px 2px 6px",
    borderRadius: "999px",
    fontSize: "12px",
    fontWeight: 800,
    color: "var(--z-wings-deep)",
    background: "#fff",
    boxShadow: "0 4px 12px rgb(0 0 0 / 35%)",
    "--z-feather-cut": "rgb(255 255 255 / 70%)",
  },
});

const HeroTitle = styled("h2", {
  base: {
    margin: "6px 0 0",
    fontSize: "22px",
    fontWeight: 800,
    lineHeight: "28px",
    textShadow: "0 2px 12px rgb(0 0 0 / 40%)",
  },
});

const HeroSub = styled("p", {
  base: {
    margin: 0,
    maxWidth: "46ch",
    fontSize: "14px",
    color: "rgb(255 255 255 / 82%)",
  },
});

/** the road to level 3: a dark groove outlined in white */
const Track = styled("div", {
  base: {
    position: "relative",
    alignSelf: "stretch",
    height: "8px",
    margin: "52px 48px 38px",
    borderRadius: "999px",
    background: "rgb(0 0 0 / 40%)",
    boxShadow: "inset 0 0 0 1px rgb(255 255 255 / 35%)",
  },
});

const TrackFill = styled("div", {
  base: {
    position: "absolute",
    insetBlock: 0,
    insetInlineStart: 0,
    borderRadius: "999px",
    background: "var(--z-wings-gradient)",
    boxShadow: "0 0 10px rgb(255 255 255 / 70%)",
    transition: "width .5s ease",
    overflow: "hidden",
    // light runs along the gold once when the window opens (sheen())
    "& > i": {
      position: "absolute",
      inset: 0,
      background:
        "linear-gradient(100deg, transparent 20%, rgb(255 255 255 / 75%) 50%, transparent 80%)",
      transform: "translateX(-120%)",
    },
    "&:dir(rtl)": {
      background: "var(--z-wings-gradient)",
    },
  },
});

/**
 * A level stop on the line: the level's feathers fanned out, as on the level
 * cards below. Gold and lit once the level is reached, faded before.
 */
const Marker = styled("div", {
  base: {
    position: "absolute",
    zIndex: 1,
    top: "50%",
    width: "0",
    height: "0",
    "& > i": {
      position: "absolute",
      left: "50%",
      bottom: "2px",
      translate: "-50% 0",
      display: "flex",
      // drawn left to right in every language
      direction: "ltr",
      filter:
        "grayscale(1) brightness(.8) drop-shadow(0 3px 6px rgb(0 0 0 / 35%))",
      opacity: 0.55,
      transition: "filter .4s ease, opacity .4s ease, transform .4s ease",
      "& svg": { transformOrigin: "15% 85%" },
      "& svg + svg": { marginInlineStart: "-26px" },
      "&[data-count='2'] svg:nth-child(1)": { rotate: "-16deg" },
      "&[data-count='2'] svg:nth-child(2)": { rotate: "10deg" },
      "&[data-count='3'] svg:nth-child(1)": { rotate: "-26deg" },
      "&[data-count='3'] svg:nth-child(3)": { rotate: "22deg" },
    },
    "&[data-reached=true] > i": {
      opacity: 1,
      transform: "translateY(-2px)",
      filter:
        "drop-shadow(0 0 8px color-mix(in srgb, var(--z-wings) 70%, transparent)) drop-shadow(0 3px 6px rgb(0 0 0 / 35%))",
    },
    "& > span": {
      position: "absolute",
      top: "18px",
      left: "50%",
      translate: "-50% 0",
      whiteSpace: "nowrap",
      fontSize: "12px",
      fontWeight: 700,
      color: "rgb(255 255 255 / 65%)",
    },
    "&[data-reached=true] > span": { color: "#fff" },
  },
});

const Tally = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "center",
    alignItems: "baseline",
    gap: "8px",
    fontSize: "14px",
    "& strong": { fontSize: "16px", fontWeight: 800 },
    "& span": { color: "rgb(255 255 255 / 75%)" },
    "& em": {
      fontStyle: "normal",
      fontWeight: 700,
      color: "var(--z-wings-light)",
    },
  },
});

const Content = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    padding: "16px 20px 20px",
    background: "var(--z-bg-raised)",
  },
});

const ErrorLine = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "8px 12px",
    borderRadius: "var(--z-box-radius)",
    fontSize: "13px",
    color: "var(--z-fg-primary)",
    background: "var(--z-box-bg)",
    "& svg": { color: "var(--z-danger, #F27488)", flexShrink: 0 },
    "& > span": { flex: 1 },
    border: "var(--z-box-border)",
  },
});

const GiveButton = styled("button", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "10px",
    height: "50px",
    border: "none",
    borderRadius: "14px",
    background: GIVE_GRADIENT,
    // dark ink on the lavender (5.4:1 or more across the gradient)
    color: "var(--z-wings-deep)",
    fontSize: "16px",
    fontWeight: 800,
    cursor: "pointer",
    boxShadow:
      "0 8px 24px color-mix(in srgb, var(--z-wings) 35%, transparent), inset 0 1px 0 rgb(255 255 255 / 35%)",
    transition: "filter .15s, transform .15s",
    "--z-feather-cut":
      "color-mix(in srgb, var(--z-wings-deep) 55%, transparent)",
    "& small": { fontSize: "13px", fontWeight: 700, opacity: 0.95 },
    "& > svg": { transition: "transform .25s ease" },
    "&:hover:not(:disabled)": { filter: "brightness(1.07)" },
    "&:hover:not(:disabled) > svg": {
      transform: "translateY(-2px) rotate(-12deg)",
    },
    "@media (prefers-reduced-motion: reduce)": {
      "& > svg": { transition: "none" },
      "&:hover:not(:disabled) > svg": { transform: "none" },
    },
    "&:active:not(:disabled)": { transform: "translateY(1px)" },
    "&:disabled": { opacity: 0.6, cursor: "default" },
  },
});

const Divider = styled("i", {
  base: {
    width: "1px",
    height: "20px",
    background: "rgb(255 255 255 / 45%)",
  },
});

const Note = styled("p", {
  base: {
    margin: 0,
    textAlign: "center",
    fontSize: "12px",
    color: "var(--z-fg-muted)",
    // the store is closed: said in words, not only by a dimmed button
    "&[data-closed]": { fontSize: "13px", color: "var(--z-fg-primary)" },
  },
});

const Mine = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "10px 14px",
    borderRadius: "var(--z-box-radius)",
    fontSize: "13px",
    color: "var(--z-fg-primary)",
    background: "var(--z-box-bg)",
    border: "var(--z-box-border)",
    // the feather icon here stands for a Wing, so it wears the Wings colours
    "--z-premium": "var(--z-wings)",
    "--z-premium-light": "var(--z-wings-light)",
    "--z-premium-deep": "var(--z-wings-deep)",
    "& > span": { flex: 1 },
  },
});

const TextButton = styled("button", {
  base: {
    border: "none",
    background: "none",
    padding: 0,
    color: WINGS,
    fontSize: "13px",
    fontWeight: 700,
    cursor: "pointer",
    "&:disabled": { opacity: 0.6 },
  },
});

const Upsell = styled("button", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    padding: "10px 14px",
    border: "1px dashed color-mix(in srgb, var(--z-wings) 40%, transparent)",
    borderRadius: "12px",
    background: "transparent",
    color: "var(--z-fg-secondary)",
    fontSize: "13px",
    cursor: "pointer",
    "& svg": { color: WINGS },
    "&:hover": {
      background: "color-mix(in srgb, var(--z-wings) 6%, transparent)",
      color: "var(--z-fg-primary)",
    },
    // direction icons turn by themselves in right-to-left (styles.css)
  },
});

const Levels = styled("div", {
  base: {
    display: "grid",
    // the three levels side by side; one under the other only on phones
    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
    gap: "8px",
    "@media (max-width: 520px)": { gridTemplateColumns: "minmax(0, 1fr)" },
  },
});

/** what a server has with no Feathers, before the levels */
const FreeLine = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "4px 12px",
    marginTop: "4px",
    fontSize: "12px",
    color: "var(--z-fg-muted)",
    fontVariantNumeric: "tabular-nums",
    "& span": { fontWeight: 700, color: "var(--z-fg-secondary)" },
  },
});

/** two tones: a coloured head, a plain body, a white wave between */
const LevelCard = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    borderRadius: "var(--z-box-radius)",
    background: "var(--z-box-bg)",
    border: "var(--z-box-border)",
    "& ul": {
      margin: 0,
      padding: "8px 16px 16px",
      listStyle: "none",
      display: "flex",
      flexDirection: "column",
      gap: "12px",
    },
    "& li": {
      display: "flex",
      alignItems: "center",
      gap: "11px",
      fontVariantNumeric: "tabular-nums",
    },
    "& li > div": { display: "flex", flexDirection: "column", minWidth: 0 },
    "& li bdi": {
      fontSize: "15px",
      fontWeight: 700,
      lineHeight: "19px",
      color: "var(--z-fg-secondary)",
      whiteSpace: "nowrap",
    },
    "& li small": {
      fontSize: "12px",
      lineHeight: "15px",
      color: "var(--z-fg-muted)",
      // long German words break with a hyphen, not cut off
      hyphens: "auto",
      overflowWrap: "anywhere",
    },
    "& li .z-icon": { flexShrink: 0, "--z-icon-color": "var(--z-fg-muted)" },
    "& li[data-off=true]": { opacity: 0.45 },
    "&[data-unlocked=true]": {
      borderColor: "color-mix(in srgb, var(--z-wings) 55%, transparent)",
      "& li bdi": { color: "var(--z-fg-primary)" },
      "& li .z-icon": { "--z-icon-color": WINGS },
    },
  },
});

/** the coloured top of a level card; ends in the same white wave as the hero */
/** where the white wave line sits, over the cut edge of the head */
const WaveLine = styled("div", {
  base: {
    position: "relative",
    height: 0,
    zIndex: 1,
    "& > svg": { bottom: "-1px" },
  },
});

const LevelHead = styled("div", {
  base: {
    // cut along the same wave the line follows
    maskImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 600 40' preserveAspectRatio='none'%3E%3Cpath d='M0 18 C 90 4, 170 30, 260 18 S 430 2, 520 16 S 590 26, 600 20 L600 41 L0 41 Z'/%3E%3C/svg%3E"), linear-gradient(#000, #000)`,
    maskSize: "100% 12px, 100% 100%",
    maskPosition: "bottom -1px left 0, 0 0",
    maskRepeat: "no-repeat",
    maskComposite: "exclude",
    WebkitMaskComposite: "xor",
    position: "relative",
    isolation: "isolate",
    overflow: "hidden",
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    padding: "62px 16px 24px",
    background:
      "radial-gradient(90% 120% at 100% 0%, rgb(255 255 255 / 6%), transparent 60%), var(--z-wings-hero)",
    color: "rgb(255 255 255 / 16%)",
    "--z-feather-cut": "var(--z-wings-deep)",
    "[data-unlocked=true] > &": {
      background:
        "radial-gradient(90% 120% at 0% 0%, rgb(255 255 255 / 45%), transparent 60%), var(--z-wings-gradient)",
      color: "var(--z-wings-deep)",
      "--z-feather-cut":
        "color-mix(in srgb, var(--z-wings-deep) 75%, transparent)",
      "& strong, & em": { color: "var(--z-wings-deep)" },
      "& span": { color: "var(--z-wings-deep)" },
    },
    "& strong": {
      fontSize: "18px",
      fontWeight: 800,
      color: "var(--z-fg-primary)",
    },
    "& span": {
      fontSize: "13px",
      lineHeight: "16px",
      color: "var(--z-fg-secondary)",
    },
    "& em": {
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      fontStyle: "normal",
      fontSize: "12px",
      fontWeight: 700,
    },
  },
});

/** a level wears as many feathers as its number, fanned at the end */
const LevelFan = styled("div", {
  base: {
    position: "absolute",
    zIndex: -1,
    // the level's feathers at the top of the card, fanned
    insetInlineStart: "10px",
    _rtl: { scale: "-1 1" },
    top: "10px",
    display: "flex",
    // drawn left to right in every language; only its side follows the page
    direction: "ltr",
    filter: "drop-shadow(0 3px 6px rgb(0 0 0 / 30%))",
    "& svg": { transformOrigin: "15% 85%" },
    "& svg + svg": { marginInlineStart: "-20px" },
    "&[data-count='2'] svg:nth-child(1)": { rotate: "-16deg" },
    "&[data-count='2'] svg:nth-child(2)": { rotate: "10deg" },
    "&[data-count='3'] svg:nth-child(1)": { rotate: "-26deg" },
    "&[data-count='3'] svg:nth-child(3)": { rotate: "22deg" },
  },
});

const LevelName = styled("div", {
  base: {
    width: "100%",
    display: "flex",
    flexDirection: "column",
    gap: "3px",
    minWidth: 0,
  },
});

/** how far a locked level is: a thin white line filling up */
const MiniBar = styled("div", {
  base: {
    height: "4px",
    marginTop: "3px",
    borderRadius: "999px",
    background: "rgb(255 255 255 / 10%)",
    overflow: "hidden",
    "& i": {
      display: "block",
      height: "100%",
      borderRadius: "999px",
      background: "var(--z-wings-gradient)",
    },
  },
});

const People = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    marginTop: "4px",
  },
});

const PeopleTitle = styled("div", {
  base: { fontSize: "12px", fontWeight: 700, color: "var(--z-fg-muted)" },
});

const PeopleList = styled("div", {
  base: { display: "flex", flexWrap: "wrap", gap: "6px" },
});

const Person = styled("div", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    padding: "3px 10px 3px 3px",
    borderRadius: "999px",
    background: "var(--z-bg-input)",
    fontSize: "13px",
    color: "var(--z-fg-primary)",
    "& small": { color: WINGS, fontWeight: 700 },
  },
});

/** Where the button sits, so the feathers can fly up out of it */
const GiveWrap = styled("div", {
  base: { position: "relative", display: "flex", flexDirection: "column" },
});

/**
 * A handful of Zrzur's drawn feathers rising from the button, once, when a
 * Feather was given. Nothing moves for people who turned motion off.
 */
function FeatherFlight() {
  const reduced =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const flights = [
    { x: -120, y: -150, r: -40, d: 0, size: 26 },
    { x: -60, y: -190, r: -15, d: 60, size: 22 },
    { x: 0, y: -210, r: 8, d: 30, size: 30 },
    { x: 55, y: -180, r: 25, d: 90, size: 22 },
    { x: 115, y: -145, r: 45, d: 20, size: 26 },
    { x: -25, y: -130, r: -60, d: 140, size: 18 },
    { x: 35, y: -125, r: 70, d: 120, size: 18 },
  ];
  const fly = (element: HTMLElement, flight: (typeof flights)[number]) =>
    element.animate?.(
      [
        {
          transform: "translate(-50%, 0) rotate(0deg) scale(.6)",
          opacity: 0,
          // the rise slows down at the top; the fade is even
          easing: "cubic-bezier(.2, .7, .3, 1)",
        },
        { opacity: 1, offset: 0.12 },
        { opacity: 1, offset: 0.6 },
        {
          transform: `translate(calc(-50% + ${flight.x}px), ${flight.y}px) rotate(${flight.r}deg) scale(1)`,
          opacity: 0,
        },
      ],
      {
        duration: 1500,
        delay: flight.d,
        fill: "both",
      },
    );
  return (
    <Show when={!reduced}>
      <Flight aria-hidden="true">
        <For each={flights}>
          {(flight) => {
            let element!: HTMLSpanElement;
            // started once the feather is on the page
            onMount(() => requestAnimationFrame(() => fly(element, flight)));
            return (
              <span ref={element}>
                <DrawnFeather tone="gold" size={flight.size} />
              </span>
            );
          }}
        </For>
      </Flight>
    </Show>
  );
}

const Flight = styled("div", {
  base: {
    position: "absolute",
    insetInline: 0,
    top: "10px",
    height: 0,
    pointerEvents: "none",
    zIndex: 2,
    "& > span": { position: "absolute", left: "50%", top: 0, opacity: 0 },
  },
});
