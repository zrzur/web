import {
  For,
  Show,
  createEffect,
  createResource,
  createSignal,
  onCleanup,
  onMount,
} from "solid-js";

import { Portal } from "solid-js/web";

import { Plural, Trans, useLingui } from "@lingui/solid/macro";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { useServerTagLabels } from "@revolt/app/interface/settings/server/serverTagLabels";
import { backCloses } from "@revolt/common/lib/backCloses";

import { useClient } from "@revolt/client";
import {
  BASE_VOICE_BITRATE,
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
import {
  type PerkPrice,
  DEFAULT_PERKS,
  SERVER_TAG_BADGES,
  serverTagApi,
  serverTagOfServer,
} from "@revolt/client/serverTags";
import { Avatar, DialogProps } from "@revolt/ui";
import { ServerTag } from "@revolt/ui/components/features/profiles/ServerTag";
import { ServerTagBadge } from "@revolt/ui/components/features/profiles/ServerTagBadge";
import { DrawnFeather } from "@revolt/ui/icons/DrawnFeather";
import { FeatherIcon } from "@revolt/ui/icons/FeatherIcon";
import { Icon } from "@revolt/ui/icons/Icon";
import { FeatherField } from "@revolt/ui/icons/PremiumArt";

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
  // sections rise in as they scroll into view (not with reduced motion)
  let revealObserver: IntersectionObserver | undefined;
  const reveal = (root: HTMLElement) =>
    queueMicrotask(() => {
      if (
        typeof IntersectionObserver === "undefined" ||
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
      )
        return;
      revealObserver?.disconnect();
      revealObserver = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            entry.target.removeAttribute("data-hidden");
            revealObserver?.unobserve(entry.target);
          }
        },
        { root: scrollerRef, rootMargin: "0px 0px -8% 0px" },
      );
      for (const part of root.querySelectorAll(":scope > section")) {
        part.setAttribute("data-hidden", "true");
        revealObserver.observe(part);
      }
    });
  onCleanup(() => revealObserver?.disconnect());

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
  // the level counts the Wings the server's perks do not use
  const perksUsed = () => perkInfo()?.wings.used ?? 0;
  const levelCount = () => Math.max(0, count() - perksUsed());
  const next = () => nextLevel(levelCount());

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

  // phones: Back closes the page
  backCloses(
    () => !!props.show,
    () => props.onClose(),
  );

  // buying needs the payment box: the buttons up top and at the bottom
  // bring it into view and onto the first control
  let scrollerRef: HTMLDivElement | undefined;
  let checkoutRef: HTMLDivElement | undefined;
  const [sheetOpen, setSheetOpen] = createSignal(false);
  const toCheckout = () => {
    setSheetOpen(true);
    requestAnimationFrame(() =>
      checkoutRef
        ?.querySelector<HTMLElement>("input, button:not(:disabled)")
        ?.focus({ preventScroll: true }),
    );
  };

  // the server perks (proposal 0025): the catalogue, and which are on
  const tagLabels = useServerTagLabels();
  const [perkInfo, { refetch: refetchPerks }] = createResource(
    () => props.server.id,
    (id) =>
      serverTagApi(client())
        .perks(id)
        .then((answer) => answer.state)
        .catch(() => undefined),
  );
  const perkCatalog = (): PerkPrice[] =>
    perkInfo()?.catalog.length ? perkInfo()!.catalog : DEFAULT_PERKS;
  // the server tag, the one perk: its price and whether it is on
  const tagWings = () =>
    perkCatalog().find((perk) => perk.id === "server_tag")?.wings ?? 1;
  const tagOn = () => !!perkInfo()?.active.includes("server_tag");
  // as on Discord: the tag is bought on its own, no level needed. With a
  // free Wing on the server a manager turns it on here; else give one
  const tagFree = () => (perkInfo()?.wings.free ?? 0) >= tagWings();
  const canTurnOnTag = () =>
    tagFree() && props.server.havePermission("ManageServer");
  const turnOnTag = () =>
    run(async () => {
      await serverTagApi(client()).perkOn(props.server.id, "server_tag");
      await refetchPerks();
    });
  // the server's own tag when it has one, else a sample
  const tagPreview = () =>
    serverTagOfServer(props.server) ?? {
      tag: "ZRZ",
      badge: "shield",
      colour: "#e0195f",
    };

  // the comparison table: what each level gives, a dash where it doesn't
  const yes = () => <Icon name="check" size={18} />;
  const no = () => <span aria-label={t`No`}>–</span>;
  const kbps = (bitrate: number) => `${Math.round(bitrate / 1000)} kbps`;
  type LevelEntry = ReturnType<typeof levels>[number];
  // emoji are a level perk only when a level gives more than a server has
  // without Feathers (with the store closed every server has the full cap)
  const freeEmoji = () => plans()?.free_server_emoji ?? 50;
  const emojiIsPerk = () =>
    levels().some((entry) => entry.server_emoji > freeEmoji());
  const compareRows = () => [
    ...(emojiIsPerk()
      ? [
          {
            label: t`Emoji`,
            free: String(freeEmoji()),
            level: (entry: LevelEntry) => String(entry.server_emoji),
          },
        ]
      : []),
    {
      label: t`Sounds`,
      free: String(freeSounds()),
      level: (entry: LevelEntry) => String(sounds(entry)),
    },
    {
      label: t`Uploads`,
      free: plans()?.free
        ? formatMegabytes(plans()!.free.attachments, locale())
        : "–",
      level: (entry: LevelEntry) =>
        formatMegabytes(entry.attachments, locale()),
    },
    {
      label: t`Screen share`,
      free: plans()?.free
        ? stream(plans()!.free.video_resolution, plans()!.free.video_framerate)
        : "–",
      level: (entry: LevelEntry) =>
        stream(entry.video_resolution, entry.video_framerate),
    },
    {
      label: t`Voice quality`,
      free: kbps(BASE_VOICE_BITRATE),
      level: (entry: LevelEntry) => kbps(entry.voice_bitrate),
    },
    {
      label: t`Custom invite link`,
      free: no(),
      level: (entry: LevelEntry) => (entry.vanity_invite ? yes() : no()),
    },
  ];

  return (
    <Portal mount={document.getElementById("floating")!}>
      <Show when={props.show}>
        <div
          class={layer}
          data-native={!!window.native}
          role="dialog"
          aria-modal="true"
          aria-label={t`Wings for ${props.server.name}`}
          data-testid="server-wings-page"
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            // Escape closes the payment window first, then the page
            if (sheetOpen()) setSheetOpen(false);
            else props.onClose();
          }}
        >
          <Close type="button" aria-label={t`Close`} onClick={props.onClose}>
            <Icon name="x" size={20} />
          </Close>
          <div class={scroller} ref={scrollerRef}>
            <Hero data-level={level()}>
              <FeatherField tone="gold" drift />

              <IconFrame data-level={level()}>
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

              <HeroName>
                <bdi>{props.server.name}</bdi>
              </HeroName>
              <h1 class={headline}>
                <Trans>Give this server Wings, unlock perks for everyone</Trans>
              </h1>
              <Show when={level()}>
                <HeroSub>
                  <Trans>Level {level()} unlocked for everyone here</Trans>
                </HeroSub>
              </Show>
              <Ctas>
                <GiveButton
                  type="button"
                  data-testid="server-wings-cta"
                  disabled={
                    pending() || (!unplaced().length && !billingAvailable())
                  }
                  onClick={() =>
                    unplaced().length ? void give() : toCheckout()
                  }
                >
                  <FeatherIcon size={18} tone="plain" />
                  <span>
                    <Show
                      when={unplaced().length}
                      fallback={<Trans>Give a Wing</Trans>}
                    >
                      <Trans>Give your free Wing</Trans>
                    </Show>
                  </span>
                </GiveButton>
                <Show when={!plusActive() && billingAvailable()}>
                  <PlusButton
                    type="button"
                    data-testid="server-wings-plus"
                    onClick={() => {
                      props.onClose();
                      openModal({
                        type: "settings",
                        config: "user",
                        context: { page: "plus" },
                      });
                    }}
                  >
                    <Icon name="gift" size={16} />
                    <Trans>Get Plus with a free Wing</Trans>
                  </PlusButton>
                </Show>
              </Ctas>
              <Track>
                <TrackFill
                  style={{
                    width: `${Math.min(100, (levelCount() / top()) * 100)}%`,
                  }}
                >
                  <i ref={sheen} aria-hidden="true" />
                </TrackFill>
                <For each={levels()}>
                  {(entry) => (
                    <Marker
                      data-reached={levelCount() >= entry.supercharges}
                      style={{
                        "inset-inline-start": `${(entry.supercharges / top()) * 100}%`,
                      }}
                    >
                      <i data-count={entry.level}>
                        <For each={Array.from({ length: entry.level })}>
                          {() => <DrawnFeather tone="gold" size={36} />}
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
                      <Plural
                        value={feathers}
                        one="# Feather"
                        other="# Feathers"
                      />
                    );
                  })()}
                </strong>
                <Show when={perksUsed()}>
                  <span data-testid="server-wings-on-perks">
                    <Plural
                      value={perksUsed()}
                      one="# on server perks"
                      other="# on server perks"
                    />
                  </span>
                </Show>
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
                      {next()!.supercharges - levelCount()} more for Level{" "}
                      {next()!.level}
                    </Trans>
                  </span>
                </Show>
              </Tally>
            </Hero>

            <Content ref={(element: HTMLDivElement) => reveal(element)}>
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
                  <TextButton
                    type="button"
                    disabled={info.loading}
                    onClick={retry}
                  >
                    <Trans>Try again</Trans>
                  </TextButton>
                </ErrorLine>
              </Show>

              <Section>
                <SectionHead>
                  <h2>
                    <Trans>Levels</Trans>
                  </h2>
                  <p>
                    <Trans>
                      Every Wing counts. Each level brings more for everyone in
                      the server.
                    </Trans>
                  </p>
                </SectionHead>
                <FreeLine>
                  <span>
                    <Trans>Without Feathers</Trans>
                  </span>
                  <Show when={emojiIsPerk()}>
                    <bdi>
                      {freeEmoji()} <Trans>Emoji</Trans>
                    </bdi>
                  </Show>
                  <bdi>
                    {freeSounds()} <Trans>Sounds</Trans>
                  </bdi>
                  <Show when={plans()?.free}>
                    <bdi>
                      {formatMegabytes(plans()!.free.attachments, locale())}
                    </bdi>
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
                        ...(emojiIsPerk()
                          ? [
                              {
                                icon: "smiley" as const,
                                value: String(entry.server_emoji),
                                label: t`Emoji`,
                              },
                            ]
                          : []),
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
                          value: stream(
                            entry.video_resolution,
                            entry.video_framerate,
                          ),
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
                            {/* the level's line, as on the page's track: the
                            feather sits on it, gold as far as it is reached */}
                            {/* one feather for level 1, two for 2, three for 3 */}
                            <LevelFeathers
                              aria-hidden="true"
                              data-count={entry.level}
                            >
                              <For each={Array.from({ length: entry.level })}>
                                {() => <DrawnFeather tone="gold" size={34} />}
                              </For>
                            </LevelFeathers>
                            <LevelName>
                              <strong>
                                <Trans>Level {entry.level}</Trans>
                              </strong>
                              <LevelNeed>
                                <FeatherIcon size={12} tone="plain" />
                                {(() => {
                                  // same message as the page's tally
                                  const feathers = entry.supercharges;
                                  return (
                                    <Plural
                                      value={feathers}
                                      one="# Feather"
                                      other="# Feathers"
                                    />
                                  );
                                })()}
                              </LevelNeed>
                            </LevelName>
                            <Show when={!unlocked()}>
                              <span>
                                <Trans>
                                  {Math.max(
                                    0,
                                    entry.supercharges - levelCount(),
                                  )}{" "}
                                  more to unlock
                                </Trans>
                              </span>
                            </Show>
                          </LevelHead>
                          <ul>
                            <For each={perks()}>
                              {(perk) => (
                                <li data-off={!!perk.off}>
                                  <Icon name={perk.icon} size={20} />
                                  <span>
                                    <bdi>{perk.value}</bdi> {perk.label}
                                  </span>
                                </li>
                              )}
                            </For>
                          </ul>
                        </LevelCard>
                      );
                    }}
                  </For>
                </Levels>
              </Section>

              <Section data-testid="server-wings-perks">
                <SectionHead>
                  <h2>{tagLabels.perk("server_tag")}</h2>
                  <p>
                    <Trans>
                      Members wear the server's tag after their name, everywhere
                      on Zrzur.
                    </Trans>
                  </p>
                </SectionHead>
                <TagFeature data-on={tagOn()}>
                  <TagLook aria-hidden="true">
                    <ServerTag
                      look={{
                        tag: tagPreview().tag,
                        badge: tagPreview().badge,
                        colour: tagPreview().colour,
                      }}
                      inert
                    />
                  </TagLook>
                  <TagSide>
                    <TagBadges aria-hidden="true">
                      <For each={TAG_SAMPLE_BADGES}>
                        {(badge) => <ServerTagBadge name={badge} size={32} />}
                      </For>
                    </TagBadges>
                    <TagFoot>
                      <span>
                        <Trans>
                          {SERVER_TAG_BADGES.length} badges to choose from, all
                          free.
                        </Trans>
                      </span>
                      <WingsChip>
                        <FeatherIcon size={14} tone="plain" />
                        <Show
                          when={tagOn()}
                          fallback={
                            <Show
                              when={tagWings() > 0}
                              fallback={<Trans>Free</Trans>}
                            >
                              <Plural
                                value={tagWings()}
                                one="# Wing"
                                other="# Wings"
                              />
                            </Show>
                          }
                        >
                          <Trans>On</Trans>
                        </Show>
                      </WingsChip>
                    </TagFoot>
                    <Show when={perkInfo() && !tagOn()}>
                      <Show
                        when={canTurnOnTag()}
                        fallback={
                          <TagButton
                            type="button"
                            data-testid="server-tag-give"
                            disabled={
                              pending() ||
                              (!unplaced().length && !billingAvailable())
                            }
                            onClick={() =>
                              unplaced().length ? void give() : toCheckout()
                            }
                          >
                            <FeatherIcon size={16} tone="plain" />
                            <Trans>Give a Wing</Trans>
                          </TagButton>
                        }
                      >
                        <TagButton
                          type="button"
                          data-testid="server-tag-turn-on"
                          disabled={pending()}
                          onClick={() => void turnOnTag()}
                        >
                          <Trans>Turn on</Trans>
                        </TagButton>
                      </Show>
                    </Show>
                  </TagSide>
                </TagFeature>
              </Section>

              <Section data-testid="server-wings-compare">
                <SectionHead>
                  <h2>
                    <Trans>Compare levels</Trans>
                  </h2>
                </SectionHead>
                <TableWrap>
                  <Compare>
                    <thead>
                      <tr>
                        <th scope="col">
                          <Trans>Perks</Trans>
                        </th>
                        <th scope="col">
                          <strong>
                            <Trans>Without Wings</Trans>
                          </strong>
                        </th>
                        <For each={levels()}>
                          {(entry) => (
                            <th
                              scope="col"
                              data-next={next()?.level === entry.level}
                              data-here={level() === entry.level}
                            >
                              <Show when={next()?.level === entry.level}>
                                <Flag>
                                  <Trans>Next</Trans>
                                </Flag>
                              </Show>
                              <strong>
                                <Trans>Level {entry.level}</Trans>
                              </strong>
                              <small>
                                <Plural
                                  value={entry.supercharges}
                                  one="# Wing"
                                  other="# Wings"
                                />
                              </small>
                            </th>
                          )}
                        </For>
                      </tr>
                    </thead>
                    <tbody>
                      <For each={compareRows()}>
                        {(row) => (
                          <tr>
                            <th scope="row">{row.label}</th>
                            <td>{row.free}</td>
                            <For each={levels()}>
                              {(entry) => (
                                <td data-next={next()?.level === entry.level}>
                                  {row.level(entry)}
                                </td>
                              )}
                            </For>
                          </tr>
                        )}
                      </For>
                    </tbody>
                  </Compare>
                </TableWrap>
              </Section>

              <Section>
                <SectionHead>
                  <h2>
                    <Trans>Why give Wings</Trans>
                  </h2>
                </SectionHead>
                <Reasons>
                  <li>
                    <ReasonIcon>
                      <Icon name="users-three" size={26} />
                    </ReasonIcon>
                    <span>
                      <Trans>
                        Everyone in the server gets the perks, not only you.
                      </Trans>
                    </span>
                  </li>
                  <li>
                    <ReasonIcon>
                      <FeatherIcon size={26} tone="plain" />
                    </ReasonIcon>
                    <span>
                      <Trans>
                        Your name shows on this page among those who gave.
                      </Trans>
                    </span>
                  </li>
                  <li>
                    <ReasonIcon>
                      <Icon name="arrows-clockwise" size={26} />
                    </ReasonIcon>
                    <span>
                      <Trans>
                        Take a Wing back and give it elsewhere any time.
                      </Trans>
                    </span>
                  </li>
                  <li>
                    <ReasonIcon>
                      <Icon name="gift" size={26} />
                    </ReasonIcon>
                    <span>
                      <Trans>Zrzur Plus comes with a free Wing.</Trans>
                    </span>
                  </li>
                </Reasons>
              </Section>

              <Show when={data()?.superchargers.length}>
                <Section>
                  <SectionHead>
                    <h2>
                      <Trans>Gave Wings</Trans>
                    </h2>
                  </SectionHead>
                  <PeopleList>
                    <For each={data()!.superchargers}>
                      {(entry) => {
                        const user = () => client().users.get(entry.user_id);
                        return (
                          <Person
                            type="button"
                            disabled={!user()}
                            onClick={() => {
                              const who = user();
                              if (who)
                                openModal({ type: "user_profile", user: who });
                            }}
                          >
                            <Avatar
                              src={user()?.animatedAvatarURL}
                              fallback={user()?.displayName ?? "…"}
                              size={40}
                            />
                            <bdi>{user()?.displayName ?? "…"}</bdi>
                            <small>
                              <FeatherIcon size={12} tone="plain" />
                              {entry.count}
                            </small>
                          </Person>
                        );
                      }}
                    </For>
                  </PeopleList>
                </Section>
              </Show>

              <Section data-testid="server-wings-faq">
                <SectionHead>
                  <h2>
                    <Trans>Questions about Wings</Trans>
                  </h2>
                </SectionHead>
                <Faq>
                  <details>
                    <summary>
                      <Trans>What is a Wing?</Trans>
                    </summary>
                    <p>
                      <Trans>
                        A Wing is a monthly gift to a server or a team. The more
                        Wings a server has, the higher its level, and everyone
                        in it gets that level's perks.
                      </Trans>
                    </p>
                  </details>
                  <details>
                    <summary>
                      <Trans>How do I give one?</Trans>
                    </summary>
                    <p>
                      <Trans>
                        Press Give a Wing on this page. A free Wing from Zrzur
                        Plus goes here at once; otherwise you buy one for this
                        server.
                      </Trans>
                    </p>
                  </details>
                  <details>
                    <summary>
                      <Trans>Can I give more than one?</Trans>
                    </summary>
                    <p>
                      <Trans>
                        Yes. Every Wing you give counts towards the level.
                      </Trans>
                    </p>
                  </details>
                  <details>
                    <summary>
                      <Trans>Can I take a Wing back?</Trans>
                    </summary>
                    <p>
                      <Trans>
                        Yes. Take it back on this page, then give it to another
                        server or a team.
                      </Trans>
                    </p>
                  </details>
                  <details>
                    <summary>
                      <Trans>
                        What is the server tag, and how is it different from
                        levels?
                      </Trans>
                    </summary>
                    <p>
                      <Trans>
                        The server's owner turns the tag on in the server's
                        settings. It uses one Wing of its own and every badge
                        comes with it, free; the level counts the other Wings.
                      </Trans>
                    </p>
                  </details>
                  <details>
                    <summary>
                      <Trans>What happens when I cancel?</Trans>
                    </summary>
                    <p>
                      <Trans>
                        A bought Wing stays until the end of the month you paid
                        for, then leaves the server. Cancel any time in
                        Settings, Subscriptions.
                      </Trans>
                    </p>
                  </details>
                </Faq>
              </Section>
            </Content>

            <Sticky>
              <StickyInner>
                <Avatar
                  size={28}
                  src={props.server.iconURL}
                  fallback={props.server.name}
                  shape="rounded-square"
                />
                <bdi>{props.server.name}</bdi>
                <GiveButton
                  type="button"
                  data-size="sm"
                  disabled={
                    pending() || (!unplaced().length && !billingAvailable())
                  }
                  onClick={() =>
                    unplaced().length ? void give() : toCheckout()
                  }
                >
                  <FeatherIcon size={16} tone="plain" />
                  <span>
                    <Trans>Give a Wing</Trans>
                  </span>
                </GiveButton>
              </StickyInner>
            </Sticky>
          </div>
          <Show when={sheetOpen()}>
            <SheetLayer
              onClick={(event) => {
                if (event.target === event.currentTarget) setSheetOpen(false);
              }}
            >
              <Checkout
                ref={checkoutRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="server-wings-sheet-title"
                data-testid="server-wings-checkout"
              >
                <SheetHead>
                  <Avatar
                    size={44}
                    src={props.server.iconURL}
                    fallback={props.server.name}
                    shape="rounded-square"
                  />
                  <div>
                    <h2 id="server-wings-sheet-title">
                      <Trans>Give a Wing</Trans>
                    </h2>
                    <bdi>{props.server.name}</bdi>
                  </div>
                  <SheetClose
                    type="button"
                    aria-label={t`Close`}
                    onClick={() => setSheetOpen(false)}
                  >
                    <Icon name="x" size={18} />
                  </SheetClose>
                </SheetHead>
                <Show when={error()}>
                  <ErrorLine role="alert">
                    <Icon name="warning-circle" size={16} />
                    {error()}
                  </ErrorLine>
                </Show>
                <Show
                  when={unplaced().length || billingAvailable()}
                  fallback={
                    // the store is closed: no dead button, no price, one calm line
                    <Note data-testid="server-wings-soon">
                      <Trans>
                        Feathers come with Zrzur Plus, which opens soon.
                      </Trans>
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
                  <Show
                    when={buying() && billingPlans() && !checkoutAvailable()}
                  >
                    <Note data-closed>{t`Purchases aren't open yet.`}</Note>
                  </Show>
                  <Show when={buying() && billingPlans()}>
                    <Note>
                      <Trans>
                        {price()} a month, renews automatically until you
                        cancel. Cancel any time in Settings, Subscriptions.
                      </Trans>
                      <VatNote />
                    </Note>
                  </Show>
                </Show>
              </Checkout>
            </SheetLayer>
          </Show>
        </div>
      </Show>
    </Portal>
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
    padding: "76px 24px 56px",
    color: "var(--z-fg-primary)",
    // onyx, lit from above by one warm light
    background:
      "radial-gradient(26% 34% at 50% 16%, rgb(255 214 107 / 12%), transparent 72%), linear-gradient(180deg, var(--wp-surface) 0%, var(--wp-ink) 100%)",
    // a gold horizon where the hero ends
    "&::after": {
      content: '""',
      position: "absolute",
      insetInline: 0,
      bottom: 0,
      height: "1px",
      background:
        "linear-gradient(90deg, transparent, color-mix(in srgb, var(--z-fg-primary) 10%, transparent) 25%, color-mix(in srgb, var(--z-fg-primary) 16%, transparent) 50%, color-mix(in srgb, var(--z-fg-primary) 10%, transparent) 75%, transparent)",
      boxShadow: "none",
    },
  },
});

/** Always in reach, above the page as it scrolls */
const Close = styled("button", {
  base: {
    position: "absolute",
    top: "16px",
    insetInlineEnd: "16px",
    zIndex: 3,
    width: "40px",
    height: "40px",
    display: "grid",
    placeItems: "center",
    border: "none",
    borderRadius: "12px",
    background: "rgb(0 0 0 / 28%)",
    color: "var(--z-fg-primary)",
    cursor: "pointer",
    backdropFilter: "blur(6px)",
    "&:hover": { background: "rgb(0 0 0 / 42%)" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
  },
});

const IconFrame = styled("div", {
  base: {
    position: "relative",
    marginBottom: "8px",
    filter: "drop-shadow(0 12px 28px rgb(0 0 0 / 40%))",
    // a soft gold light behind the picture: no ring or frame around it
    "&::before": {
      content: '""',
      position: "absolute",
      inset: "-40px",
      zIndex: -1,
      borderRadius: "50%",
      background:
        "radial-gradient(circle, color-mix(in srgb, var(--z-wings) 26%, transparent), transparent 62%)",
      animation: "zHalo 4.5s ease-in-out infinite",
    },
    "@media (prefers-reduced-motion: reduce)": {
      "&::before": { animation: "none" },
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
    background: "var(--z-wings-gradient)",
    boxShadow: "0 4px 12px rgb(0 0 0 / 35%)",
    "--z-feather-cut": "rgb(255 255 255 / 70%)",
  },
});

const HeroSub = styled("p", {
  base: {
    margin: 0,
    maxWidth: "46ch",
    fontSize: "14px",
    color: "color-mix(in srgb, var(--z-fg-primary) 82%, transparent)",
  },
});

/** the road to level 3: a dark groove outlined in white */
const Track = styled("div", {
  base: {
    position: "relative",
    alignSelf: "center",
    width: "calc(100% - 96px)",
    maxWidth: "720px",
    height: "8px",
    margin: "34px 48px 40px",
    borderRadius: "999px",
    background: "color-mix(in srgb, var(--z-fg-primary) 8%, transparent)",
    boxShadow:
      "inset 0 0 0 1px color-mix(in srgb, var(--z-fg-primary) 10%, transparent)",
  },
});

const TrackFill = styled("div", {
  base: {
    position: "absolute",
    insetBlock: 0,
    insetInlineStart: 0,
    borderRadius: "999px",
    background: "var(--z-wings-gradient)",
    boxShadow: "0 0 14px rgb(255 214 107 / 65%)",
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
    // the level's feather, centred exactly on its point of the line
    "& > i": {
      position: "absolute",
      left: 0,
      top: 0,
      // standing on the line at the level's point, so the gold feathers
      // show against the dark and not over the gold line
      translate: "-50% calc(-100% + 6px)",
      display: "flex",
      alignItems: "flex-end",
      direction: "ltr",
      // fanned a little, centred together on the level's point
      "& > svg + svg": { marginInlineStart: "-6px" },
      "&[data-count='2'] > svg:first-child": { rotate: "-12deg" },
      "&[data-count='2'] > svg:last-child": { rotate: "10deg" },
      "&[data-count='3'] > svg:first-child": { rotate: "-18deg" },
      "&[data-count='3'] > svg:nth-child(2)": { translate: "0 -4px" },
      "&[data-count='3'] > svg:last-child": { rotate: "16deg" },
      filter:
        "grayscale(1) brightness(.8) drop-shadow(0 2px 4px rgb(0 0 0 / 45%))",
      opacity: 0.6,
      transition: "filter .4s ease, opacity .4s ease",
    },
    "&[data-reached=true] > i": {
      opacity: 1,
      filter:
        "drop-shadow(0 0 8px color-mix(in srgb, var(--z-wings) 60%, transparent)) drop-shadow(0 2px 4px rgb(0 0 0 / 45%))",
    },
    "& > span": {
      position: "absolute",
      top: "22px",
      left: 0,
      translate: "-50% 0",
      whiteSpace: "nowrap",
      fontSize: "12px",
      fontWeight: 700,
      color: "var(--wp-text-3)",
    },
    "&[data-reached=true] > span": { color: "var(--z-fg-primary)" },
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
    "& span": {
      color: "color-mix(in srgb, var(--z-fg-primary) 75%, transparent)",
    },
    // a dot between the parts
    "& > * + *::before": {
      content: '"·"',
      marginInlineEnd: "8px",
      color: "color-mix(in srgb, var(--z-fg-primary) 55%, transparent)",
    },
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
    gap: "56px",
    width: "100%",
    maxWidth: "1120px",
    marginInline: "auto",
    padding: "8px 24px 120px",
    _phone: { gap: "40px", padding: "8px 16px 110px" },
  },
});

// the page over everything, below the title bar (as the settings)
const layer = css({
  zIndex: 100,
  position: "fixed",
  insetInlineStart: 0,
  width: "100%",
  top: "calc(var(--z-titlebar-height, 32px) + var(--z-safe-top))",
  height: "calc(100dvh - var(--z-titlebar-height, 32px) - var(--z-safe-top))",
  // Zrzur's own colours (they follow the theme); gold is only the accent
  "--wp-ink": "var(--z-bg-frame)",
  "--wp-surface": "var(--z-box-bg, var(--z-bg-floating))",
  "--wp-surface-hi": "var(--z-bg-raised)",
  "--wp-line": "var(--z-border-soft)",
  // boxes on this page use the app's menu surface: a soft fill with a
  // light top edge, a fine border and a deep, soft shadow
  "--wp-box-bg":
    "var(--z-float-sheen, none), var(--z-popover-bg, var(--z-bg-raised))",
  "--wp-box-border":
    "1px solid var(--z-popover-border, color-mix(in srgb, var(--z-fg-primary) 11%, transparent))",
  "--wp-box-shadow":
    "inset 0 1px 0 rgb(255 255 255 / 0.05), 0 18px 40px -12px rgb(0 0 0 / 0.6), 0 2px 6px rgb(0 0 0 / 0.25)",
  "--wp-line-strong": "color-mix(in srgb, var(--z-wings) 55%, transparent)",
  "--wp-text": "var(--z-fg-primary)",
  "--wp-text-2": "var(--z-fg-secondary)",
  "--wp-text-3": "var(--z-fg-muted)",
  // gold for words: mixed with the text colour, so it reads on light too
  "--wp-gold-text":
    "color-mix(in srgb, var(--z-wings) 72%, var(--z-fg-primary))",
  "--z-status-success": "var(--wp-gold-text)",
  color: "var(--wp-text)",
  background: "var(--wp-ink)",
  // in the browser the page covers the title bar too; the desktop app
  // keeps it, since the window's buttons live there
  "&[data-native=false]": { top: 0, height: "100dvh" },
  _phone: { top: 0, height: "100dvh" },
});

const scroller = css({
  position: "relative",
  height: "100%",
  overflowY: "auto",
  overscrollBehavior: "contain",
  scrollPaddingBlockEnd: "100px",
});

const headline = css({
  margin: "6px 0 0",
  // room for descenders under the clipped gradient
  paddingBlock: "0.04em 0.16em",
  maxWidth: "20ch",
  fontSize: "clamp(30px, 5vw, 52px)",
  fontWeight: 900,
  lineHeight: 1.08,
  letterSpacing: "-0.02em",
  textWrap: "balance",
  // white into pale gold, lit from above
  background:
    "linear-gradient(180deg, var(--z-fg-primary) 35%, var(--wp-gold-text) 100%)",
  backgroundClip: "text",
  color: "transparent",
  filter: "drop-shadow(0 4px 18px rgb(0 0 0 / 35%))",
});

const HeroName = styled("div", {
  base: {
    fontSize: "16px",
    fontWeight: 700,
    color: "color-mix(in srgb, var(--z-fg-primary) 92%, transparent)",
  },
});

const Ctas = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: "10px",
    marginBlock: "14px 26px",
    "& > button": { paddingInline: "22px" },
  },
});

const PlusButton = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "8px",
    height: "50px",
    paddingInline: "20px",
    border: "var(--wp-box-border)",
    borderRadius: "14px",
    background: "var(--wp-box-bg)",
    boxShadow: "var(--wp-box-shadow)",
    color: "var(--z-fg-primary)",
    fontSize: "15px",
    fontWeight: 700,
    cursor: "pointer",
    transition: "background .2s, border-color .2s",
    "--z-icon-color": "#ffd66b",
    "&:hover": {
      filter: "brightness(1.12)",
    },
    _focusVisible: {
      outline: "2px solid var(--z-wings)",
      outlineOffset: "2px",
    },
  },
});

const Checkout = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    gap: "14px",
    width: "min(480px, 100%)",
    maxHeight: "100%",
    overflowY: "auto",
    padding: "22px",
    borderRadius: "26px",
    // a gold edge, brightest at the top
    border: "1px solid transparent",
    background:
      "linear-gradient(var(--wp-surface), var(--wp-surface)) padding-box, linear-gradient(170deg, var(--z-wings), rgb(255 214 107 / 30%) 35%, rgb(255 214 107 / 10%)) border-box",
    boxShadow: "0 40px 90px rgb(0 0 0 / 60%)",
    animation: "zPopIn .28s cubic-bezier(.2,.8,.2,1)",
    _phone: {
      width: "100%",
      borderEndStartRadius: 0,
      borderEndEndRadius: 0,
      paddingBottom: "calc(22px + var(--z-safe-bottom))",
    },
    "@media (prefers-reduced-motion: reduce)": { animation: "none" },
  },
});

/** the payment window: over the page, the page dimmed behind it */
const SheetLayer = styled("div", {
  base: {
    position: "absolute",
    inset: 0,
    zIndex: 5,
    display: "grid",
    placeItems: "center",
    padding: "24px 16px",
    background: "rgb(6 4 2 / 66%)",
    backdropFilter: "blur(8px)",
    animation: "zFadeIn .2s ease",
    _phone: { placeItems: "end center", padding: "40px 0 0" },
    "@media (prefers-reduced-motion: reduce)": { animation: "none" },
  },
});

const SheetHead = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    paddingBottom: "14px",
    borderBottom: "1px solid var(--wp-line)",
    "& > div": {
      flex: 1,
      minWidth: 0,
      display: "flex",
      flexDirection: "column",
    },
    "& h2": { margin: 0, fontSize: "18px", fontWeight: 800 },
    "& bdi": {
      fontSize: "13px",
      color: "var(--wp-text-3)",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
  },
});

const SheetClose = styled("button", {
  base: {
    flexShrink: 0,
    width: "34px",
    height: "34px",
    display: "grid",
    placeItems: "center",
    border: "var(--wp-box-border)",
    borderRadius: "10px",
    background: "transparent",
    color: "var(--wp-text-2)",
    cursor: "pointer",
    "&:hover": {
      background: "color-mix(in srgb, var(--z-fg-primary) 6%, transparent)",
    },
    _focusVisible: { outline: "2px solid var(--z-wings-light)" },
  },
});

const Section = styled("section", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "20px",
    transition: "opacity .7s ease, transform .7s cubic-bezier(.2,.7,.2,1)",
    "&[data-hidden=true]": { opacity: 0, transform: "translateY(28px)" },
  },
});

const SectionHead = styled("header", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "6px",
    textAlign: "center",
    "& h2": {
      margin: 0,
      fontSize: "clamp(22px, 3vw, 30px)",
      fontWeight: 800,
      textWrap: "balance",
    },
    "& p": {
      margin: 0,
      maxWidth: "60ch",
      fontSize: "15px",
      lineHeight: "22px",
      color: "var(--z-fg-secondary)",
    },
  },
});

/**
 * The server tag: its look large on one side, the free badges and the
 * price on the other; one row on wide screens, stacked on narrow ones
 */
const TagFeature = styled("article", {
  base: {
    display: "grid",
    gridTemplateColumns: "minmax(200px, 2fr) 3fr",
    alignItems: "stretch",
    width: "100%",
    borderRadius: "18px",
    border: "var(--wp-box-border)",
    background: "var(--wp-box-bg)",
    boxShadow: "var(--wp-box-shadow)",
    overflow: "hidden",
    "@media (max-width: 640px)": { gridTemplateColumns: "1fr" },
  },
});

/** The tag, large, on a slightly deeper ground */
const TagLook = styled("div", {
  base: {
    display: "grid",
    placeItems: "center",
    minHeight: "150px",
    padding: "24px",
    background: "color-mix(in srgb, var(--z-bg-frame) 55%, transparent)",
    borderInlineEnd: "1px solid var(--z-border-soft)",
    "--team-tag-space": "0px",
    "& > span, & > button": { transform: "scale(2)" },
    "@media (max-width: 640px)": {
      borderInlineEnd: "none",
      borderBottom: "1px solid var(--z-border-soft)",
      minHeight: "120px",
    },
  },
});

const TagSide = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
    gap: "16px",
    padding: "22px 24px",
    minWidth: 0,
  },
});

/** A sample of the badges: two rows of eight (four of four on phones) */
const TagBadges = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(8, 32px)",
    justifyContent: "space-between",
    rowGap: "12px",
    columnGap: "8px",
    "@media (max-width: 640px)": {
      gridTemplateColumns: "repeat(4, 32px)",
      justifyContent: "space-around",
    },
  },
});

/** The tag card's own action: turn the tag on, or give a Wing for it */
const TagButton = styled("button", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    height: "40px",
    border: "1px solid var(--wp-line-strong)",
    borderRadius: "8px",
    background: "var(--z-wings, var(--z-accent))",
    color: "var(--z-wings-deep, var(--z-fg-on-accent))",
    fontSize: "14px",
    fontWeight: 700,
    cursor: "pointer",
    "--z-feather-cut":
      "color-mix(in srgb, var(--z-wings-deep) 55%, transparent)",
    "&:hover:not(:disabled)": { filter: "brightness(1.06)" },
    "&:disabled": { opacity: 0.55, cursor: "not-allowed" },
    "&:focus-visible": {
      outline: "2px solid var(--z-focus, var(--z-accent))",
      outlineOffset: "2px",
    },
  },
});

const TagFoot = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "10px",
    fontSize: "13px",
    color: "var(--wp-text-2)",
  },
});

/** The badges shown on the tag card: a few of each kind */
const TAG_SAMPLE_BADGES = [
  "crown",
  "flame",
  "bolt",
  "dragon",
  "cat",
  "fox",
  "panda",
  "owl",
  "pizza",
  "donut",
  "coffee",
  "guitar",
  "headphones",
  "planet",
  "rainbow",
  "sun",
] as const;

const WingsChip = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "5px",
    padding: "4px 10px",
    borderRadius: "999px",
    fontSize: "12px",
    fontWeight: 700,
    color: "var(--z-wings-ink, var(--z-fg-primary))",
    background: "color-mix(in srgb, var(--z-fg-primary) 6%, transparent)",
    border: "1px solid var(--wp-line-strong)",
    "[data-on=true] &": {
      color: "var(--z-wings-deep)",
      background: "var(--z-wings-gradient)",
      borderColor: "transparent",
      "--z-feather-cut":
        "color-mix(in srgb, var(--z-wings-deep) 55%, transparent)",
    },
  },
});

const TableWrap = styled("div", {
  base: {
    overflowX: "auto",
    borderRadius: "18px",
    border: "1px solid var(--z-border-soft)",
    background: "var(--wp-box-bg)",
    boxShadow: "var(--wp-box-shadow)",
  },
});

const Compare = styled("table", {
  base: {
    width: "100%",
    minWidth: "560px",
    borderCollapse: "collapse",
    fontSize: "14px",
    fontVariantNumeric: "tabular-nums",
    "& th, & td": {
      padding: "14px 16px",
      textAlign: "center",
      borderBlockEnd: "1px solid var(--z-border-soft)",
    },
    "& tbody tr:last-child th, & tbody tr:last-child td": {
      borderBlockEnd: "none",
    },
    "& thead th": {
      position: "relative",
      verticalAlign: "bottom",
      paddingBlockStart: "26px",
    },
    "& thead th:first-child, & tbody th": {
      textAlign: "start",
      fontWeight: 600,
      color: "var(--z-fg-secondary)",
    },
    "& thead strong": { display: "block", fontSize: "15px", fontWeight: 800 },
    "& thead small": {
      fontSize: "12px",
      fontWeight: 500,
      color: "var(--z-fg-muted)",
    },
    // "25 MB", "128 kbps" read left to right in Arabic too
    "& td": { fontWeight: 700, direction: "ltr", unicodeBidi: "isolate" },
    "& td:nth-child(2)": { fontWeight: 500, color: "var(--z-fg-muted)" },
    "& td span[aria-label]": { color: "var(--z-fg-muted)", fontWeight: 500 },
    // the next level stands out, as a column
    // the next level: a gold outline around its column, as a frame
    "& [data-next=true]": {
      borderInline: "2px solid var(--z-wings)",
      background: "rgb(255 214 107 / 3%)",
    },
    "& thead [data-next=true]": {
      borderBlockStart: "2px solid var(--z-wings)",
    },
    "& tbody tr:last-child [data-next=true]": {
      borderBlockEnd: "2px solid var(--z-wings)",
    },
    "& [data-here=true] strong": { color: "var(--z-status-success)" },
  },
});

const Flag = styled("span", {
  base: {
    position: "absolute",
    top: "6px",
    insetInline: 0,
    marginInline: "auto",
    width: "fit-content",
    padding: "1px 8px",
    borderRadius: "999px",
    fontSize: "11px",
    fontWeight: 800,
    color: "var(--z-wings-deep)",
    background: GIVE_GRADIENT,
  },
});

const Reasons = styled("ul", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
    gap: "16px",
    margin: 0,
    padding: 0,
    listStyle: "none",
    "& li": {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      gap: "14px",
      minHeight: "150px",
      padding: "26px 22px",
      textAlign: "center",
      borderRadius: "12px",
      border: "var(--wp-box-border)",
      background: "var(--wp-box-bg)",
      boxShadow: "var(--wp-box-shadow)",
      fontSize: "14px",
      lineHeight: "20px",
      color: "var(--wp-text-2)",
      textWrap: "balance",
    },
  },
});

const Faq = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    width: "100%",
    maxWidth: "860px",
    marginInline: "auto",
    "& details": {
      borderRadius: "14px",
      background: "var(--wp-box-bg)",
      boxShadow: "var(--wp-box-shadow)",
      border: "1px solid var(--z-border-soft)",
    },
    "& summary": {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "12px",
      padding: "14px 18px",
      fontSize: "15px",
      fontWeight: 650,
      cursor: "pointer",
      listStyle: "none",
      borderRadius: "inherit",
      "&::-webkit-details-marker": { display: "none" },
      // a chevron drawn in CSS, turning when open
      "&::after": {
        content: '""',
        flexShrink: 0,
        width: "8px",
        height: "8px",
        // physical sides: the arrow points down in both directions
        borderRight: "2px solid var(--z-fg-muted)",
        borderBottom: "2px solid var(--z-fg-muted)",
        transform: "rotate(45deg)",
        transition: "transform .2s",
      },
      _focusVisible: { outline: "2px solid var(--z-focus)" },
    },
    "& details[open]": {
      borderColor: "var(--wp-line-strong)",
      background: "var(--wp-box-bg)",
      boxShadow: "var(--wp-box-shadow)",
    },
    "& details[open] summary::after": { transform: "rotate(-135deg)" },
    "& p": {
      margin: 0,
      padding: "0 18px 16px",
      fontSize: "14px",
      lineHeight: "22px",
      color: "var(--z-fg-secondary)",
    },
    "@media (prefers-reduced-motion: reduce)": {
      "& summary::after": { transition: "none" },
    },
  },
});

/** The server and the button, always at hand at the bottom */
const Sticky = styled("div", {
  base: {
    position: "sticky",
    bottom: 0,
    zIndex: 2,
    display: "flex",
    justifyContent: "center",
    padding: "0 12px calc(16px + var(--z-safe-bottom))",
    pointerEvents: "none",
  },
});

const StickyInner = styled("div", {
  base: {
    pointerEvents: "all",
    display: "flex",
    alignItems: "center",
    gap: "12px",
    maxWidth: "100%",
    padding: "8px 8px 8px 12px",
    borderRadius: "16px",
    background: "var(--wp-box-bg)",
    border: "var(--wp-box-border)",
    boxShadow: "var(--wp-box-shadow)",
    "& > bdi": {
      fontWeight: 700,
      fontSize: "14px",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      maxWidth: "36vw",
    },
    "& > button": { height: "42px", paddingInline: "18px", fontSize: "15px" },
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
    position: "relative",
    overflow: "hidden",
    isolation: "isolate",
    // a light passing over the gold now and then
    "&::after": {
      content: '""',
      position: "absolute",
      insetBlock: 0,
      insetInlineStart: 0,
      width: "45%",
      zIndex: -1,
      background:
        "linear-gradient(90deg, transparent, rgb(255 255 255 / 55%), transparent)",
      animation: "zShine 4.2s ease-in-out infinite",
      pointerEvents: "none",
    },
    "&:disabled::after": { display: "none" },
    "& small": { fontSize: "13px", fontWeight: 700, opacity: 0.95 },
    "& > svg": { transition: "transform .25s ease" },
    "&:hover:not(:disabled)": { filter: "brightness(1.07)" },
    "&:hover:not(:disabled) > svg": {
      transform: "translateY(-2px) rotate(-12deg)",
    },
    "@media (prefers-reduced-motion: reduce)": {
      "& > svg": { transition: "none" },
      "&:hover:not(:disabled) > svg": { transform: "none" },
      "&::after": { display: "none" },
    },
    "&:active:not(:disabled)": { transform: "translateY(1px)" },
    "&:disabled": { opacity: 0.6, cursor: "default" },
  },
});

const Divider = styled("i", {
  base: {
    width: "1px",
    height: "20px",
    background: "color-mix(in srgb, var(--z-fg-primary) 45%, transparent)",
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

const Levels = styled("div", {
  base: {
    display: "grid",
    // the three levels side by side; one under the other only on phones
    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
    gap: "14px",
    "@media (max-width: 760px)": { gridTemplateColumns: "minmax(0, 1fr)" },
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

const LevelCard = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    borderRadius: "16px",
    border: "var(--wp-box-border)",
    background: "var(--wp-box-bg)",
    boxShadow: "var(--wp-box-shadow)",
    "& ul": {
      margin: 0,
      padding: "4px 20px 22px",
      listStyle: "none",
      display: "flex",
      flexDirection: "column",
      gap: "12px",
    },
    "& li": {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      fontSize: "14px",
      lineHeight: "20px",
      color: "var(--wp-text-2)",
      fontVariantNumeric: "tabular-nums",
    },
    "& li bdi": { fontWeight: 700, color: "var(--wp-text)" },
    "& li .z-icon": { flexShrink: 0, "--z-icon-color": "var(--wp-text-2)" },
    "& li[data-off=true]": { opacity: 0.4 },
  },
});

/** the coloured top of a level card; ends in the same white wave as the hero */

const LevelHead = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "4px",
    padding: "20px 20px 18px",
    marginBottom: "14px",
    borderBottom: "1px solid var(--wp-line)",
    "& strong": {
      fontSize: "20px",
      fontWeight: 800,
      color: "var(--wp-text)",
    },
    "& > span": {
      fontSize: "13px",
      lineHeight: "16px",
      color: "var(--wp-text-3)",
    },
  },
});

/** the level's feathers, side by side and fanned a little */
const LevelFeathers = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-end",
    height: "40px",
    marginBottom: "12px",
    direction: "ltr",
    "& > svg": {
      marginInline: "-3px",
      filter: "drop-shadow(0 3px 6px rgb(0 0 0 / 50%))",
    },
    // a light fan: outer feathers lean out, the middle one stands up
    "&[data-count='2'] > svg:first-child": { rotate: "-10deg" },
    "&[data-count='2'] > svg:last-child": { rotate: "8deg" },
    "&[data-count='3'] > svg:first-child": { rotate: "-16deg" },
    "&[data-count='3'] > svg:last-child": { rotate: "14deg" },
    "&[data-count='3'] > svg:nth-child(2)": { translate: "0 -4px" },
    "[data-unlocked=false] &": {
      "& > svg": { filter: "grayscale(1) brightness(.7)", opacity: 0.55 },
    },
  },
});

const LevelName = styled("div", {
  base: {
    width: "100%",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "8px",
    minWidth: 0,
  },
});

/** how many Wings a level needs: a quiet chip, as Discord shows Boosts */
const LevelNeed = styled("span", {
  base: {
    flexShrink: 0,
    display: "inline-flex",
    alignItems: "center",
    gap: "5px",
    padding: "4px 10px",
    borderRadius: "8px",
    fontSize: "12px",
    fontWeight: 700,
    color: "var(--wp-text-2)",
    background: "var(--wp-surface-hi)",
    "--z-feather-cut": "rgb(0 0 0 / 30%)",
    "& svg": { color: "var(--wp-text-3)" },
  },
});

const PeopleList = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: "10px",
  },
});

/** someone who gave: opens their profile */
const Person = styled("button", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    width: "min(260px, 100%)",
    padding: "10px 14px 10px 10px",
    borderRadius: "12px",
    border: "var(--wp-box-border)",
    background: "var(--wp-box-bg)",
    boxShadow: "var(--wp-box-shadow)",
    color: "var(--wp-text)",
    font: "inherit",
    textAlign: "start",
    cursor: "pointer",
    transition: "background .15s ease, border-color .15s ease",
    "&:hover:not(:disabled)": {
      background: "var(--wp-surface-hi)",
      borderColor: "color-mix(in srgb, var(--z-fg-primary) 14%, transparent)",
    },
    "&:focus-visible": {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
    "&:disabled": { cursor: "default" },
    "& bdi": {
      flex: 1,
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      fontSize: "14px",
      fontWeight: 700,
    },
    "& small": {
      flexShrink: 0,
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      fontSize: "13px",
      fontWeight: 800,
      color: "var(--wp-gold-text)",
      fontVariantNumeric: "tabular-nums",
      "--z-feather-cut": "rgb(0 0 0 / 30%)",
    },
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

const ReasonIcon = styled("span", {
  base: {
    display: "flex",
    // the icon alone, in gold, a little larger: no ring or tile around it
    "--z-icon-color": "var(--z-wings)",
    color: "var(--z-wings)",
    "--z-feather-cut": "rgb(0 0 0 / 30%)",
    "& .z-icon": { width: "32px !important", height: "32px !important" },
    "& > svg": { width: "32px", height: "32px" },
  },
});
