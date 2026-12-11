import { For, JSX, Show, createUniqueId } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import {
  billingOverview,
  billingPlans,
  formatMegabytes,
  formatPrice,
  plusActive,
} from "@revolt/client/billing";
import { plusYear } from "@revolt/client/billingShown";
import { useTime } from "@revolt/i18n";
import { useModals } from "@revolt/modal";
import { VatNote } from "@revolt/modal/modals/VatNote";
import { SettingsSection } from "@revolt/ui";
import { DrawnFeather } from "@revolt/ui/icons/DrawnFeather";
import { type IconName, Icon } from "@revolt/ui/icons/Icon";

import { useSettingsNavigation } from "../../Settings";

import { TestModeNotice, billingNoticeShown } from "./TestModeNotice";

/**
 * Zrzur Plus, the one member subscription: what it gives (every line
 * here is enforced by the server), the fixed upload limits, the three
 * server levels, and what stays free
 */
export function PlusPage() {
  const { t, i18n } = useLingui();
  const dayjs = useTime();
  const { openModal } = useModals();
  const { navigate } = useSettingsNavigation();

  const plans = () => billingPlans()!;
  const locale = () => i18n().locale;
  const price = () =>
    formatPrice(plans().plus_price, plans().currency, locale());
  // prices by country (P7-06): the server gives this buyer's prices; say
  // which country they are for when they are not the base prices
  const regionName = () => {
    const { country, price_percent } = plans();
    if (!country || (price_percent ?? 100) >= 100) return undefined;
    try {
      return (
        new Intl.DisplayNames([locale()], { type: "region" }).of(country) ??
        country
      );
    } catch {
      return country;
    }
  };
  // the Plus badge feathers by how long someone has had Plus
  const tenure = () => [
    { months: 0, art: "plus", label: () => t`First month` },
    { months: 3, art: "plus_3m", label: () => t`3 months` },
    { months: 6, art: "plus_6m", label: () => t`6 months` },
    { months: 12, art: "plus_12m", label: () => t`1 year` },
    { months: 24, art: "plus_24m", label: () => t`2 years` },
    { months: 36, art: "plus_36m", label: () => t`3 years` },
  ];
  const months = () => {
    const since = billingOverview()?.plus?.started_at;
    if (!since || !plusActive()) return plusActive() ? 0 : -1;
    return Math.floor(
      (Date.now() - new Date(since).getTime()) / (30 * 86_400_000),
    );
  };
  const currentStep = () =>
    tenure()
      .filter((step) => months() >= step.months)
      .at(-1)?.months;
  const currentArt = () =>
    tenure().find((step) => step.months === currentStep())?.art ?? "plus";
  const yearPrice = () =>
    formatPrice(plusYear()?.price ?? 0, plans().currency, locale());
  const mb = (bytes: number) => formatMegabytes(bytes, locale());
  const stream = (limits: {
    video_resolution: number[];
    video_framerate: number;
  }) => `${limits.video_resolution[1]}p ${limits.video_framerate} fps`;
  const subscription = () => billingOverview()?.plus;

  // older servers don't send these yet: their numbers then
  const FALLBACK = {
    servers: [100, 200],
    voice_clips: [0, 0],
    reminders: [0, 0],
  } as const;
  const limit = (key: keyof typeof FALLBACK, plus: boolean) =>
    (
      (plus ? plans().plus : plans().free) as unknown as Record<
        string,
        number | undefined
      >
    )[key] || FALLBACK[key][plus ? 1 : 0];

  /** what Plus gives, against what everyone has for free */
  const rows = (): {
    /** "badge": the Plus badge itself, as people see it on profiles */
    icon: IconName | "badge";
    label: string;
    free?: JSX.Element;
    plus: JSX.Element;
  }[] => [
    {
      icon: "text-aa",
      label: t`Message length`,
      free: String(plans().free.message_length),
      plus: String(plans().plus.message_length),
    },
    {
      icon: "upload-simple",
      label: t`Uploads`,
      free: mb(plans().free.attachments),
      plus: mb(plans().plus.attachments),
    },
    {
      icon: "monitor-arrow-up",
      label: t`Screen share`,
      free: stream(plans().free),
      plus: stream(plans().plus),
    },
    {
      icon: "users-three",
      label: t`Servers you can join`,
      free: String(limit("servers", false)),
      plus: String(limit("servers", true)),
    },
    // only while voice clips are on (the server sends 0 otherwise)
    ...(limit("voice_clips", true) > 0
      ? [
          {
            icon: "waveform" as IconName,
            label: t`Voice clips a month`,
            free: String(limit("voice_clips", false)),
            plus: String(limit("voice_clips", true)),
          },
        ]
      : []),
    ...(limit("reminders", true) > 0
      ? [
          {
            icon: "bell-ringing" as IconName,
            label: t`Reminders at once`,
            free: String(limit("reminders", false)),
            plus: String(limit("reminders", true)),
          },
        ]
      : []),
    ...(plans().hq_lounge
      ? [
          {
            icon: "chats-circle" as IconName,
            label: t`The Feather lounge in Zrzur HQ`,
            plus: <Icon name="check" size={18} />,
          },
        ]
      : []),
    {
      icon: "feather" as IconName,
      label: t`Wings`,
      free: t`Paid`,
      plus: t`${plans().plus_free_supercharges} included`,
    },
    {
      icon: "badge" as const,
      label: t`Feather badge`,
      free: t`No badge`,
      plus: t`Yes, hide it any time`,
    },
    {
      icon: "shield-check",
      label: t`Discover review`,
      free: t`Normal queue`,
      plus: t`First in line`,
    },
  ];

  const status = () => {
    const sub = subscription();
    if (!sub) {
      return billingOverview()?.staff
        ? t`Comes with your Zrzur Staff badge`
        : "";
    }
    const date = dayjs(sub.current_period_end).format("LL");
    if (sub.source.type === "Gift") return t`Gifted Feather, ends on ${date}`;
    if (sub.source.type === "Grant") return t`Given by Zrzur, ends on ${date}`;
    if (sub.cancel_at_period_end) return t`Cancelled, ends on ${date}`;
    return t`Renews on ${date}`;
  };

  return (
    <Page>
      <Show when={billingNoticeShown()}>
        <TestModeNotice />
      </Show>

      <Hero>
        <HeroTop>
          <HeroBadge aria-hidden="true">
            <DrawnFeather art="plus" size={64} />
          </HeroBadge>
          <div>
            <HeroTitle>
              <Trans>Zrzur Feather</Trans>
            </HeroTitle>
            <HeroTagline>
              <Trans>For the people who keep Zrzur flying.</Trans>
            </HeroTagline>
          </div>
        </HeroTop>
        <HeroBottom>
          <Show
            when={plusActive()}
            fallback={
              <>
                <Price>
                  <PriceValue>{price()}</PriceValue>
                  <span>
                    <Trans>/month</Trans>
                  </span>
                </Price>
                <VatNote />
                <PriceNote>
                  <Trans>Cancel any time</Trans>
                </PriceNote>
                <Show when={regionName()}>
                  <PriceNote data-testid="plus-regional-price">
                    {t`Price for ${regionName()}`}
                  </PriceNote>
                </Show>
                <Show when={plusYear()}>
                  <YearLine>
                    {t`or ${yearPrice()} a year`}
                    <Saving>−{plusYear()!.saving}%</Saving>
                  </YearLine>
                </Show>
                <Actions>
                  <PinkButton
                    type="button"
                    onClick={() => openModal({ type: "plus_checkout" })}
                  >
                    <Trans>Get Feather for {price()}/month</Trans>
                  </PinkButton>
                  <GiftButton
                    type="button"
                    onClick={() => openModal({ type: "gift_plus" })}
                  >
                    <Icon name="gift" size={16} />
                    <Trans>Gift Feather to a friend</Trans>
                  </GiftButton>
                </Actions>
              </>
            }
          >
            <ActiveLine>
              <DrawnFeather art={currentArt()} size={30} />
              <span>
                <Trans>You have Zrzur Feather</Trans>
              </span>
              <ActiveDate>{status()}</ActiveDate>
            </ActiveLine>
            <Actions>
              <PinkButton
                type="button"
                onClick={() => navigate("subscriptions")}
              >
                <Trans>Manage subscription</Trans>
              </PinkButton>
              <GiftButton
                type="button"
                onClick={() => openModal({ type: "gift_plus" })}
              >
                <Icon name="gift" size={16} />
                <Trans>Gift Feather to a friend</Trans>
              </GiftButton>
            </Actions>
          </Show>
        </HeroBottom>
        <InkStroke />
      </Hero>

      {/* what Plus gives next to what everyone has: two plain columns */}
      <Compare role="table" aria-label={t`Zrzur Feather`}>
        <CompareRow role="row" data-head>
          <span role="columnheader" />
          <span role="columnheader">
            <Trans>Free</Trans>
          </span>
          <span role="columnheader" data-plus>
            <Trans>Zrzur Feather</Trans>
          </span>
        </CompareRow>
        <For each={rows()}>
          {(row) => (
            <CompareRow role="row">
              <span role="rowheader">
                <PerkIcon>
                  <Show
                    when={row.icon !== "badge"}
                    fallback={<DrawnFeather art={currentArt()} size={22} />}
                  >
                    <Icon name={row.icon as IconName} size={20} />
                  </Show>
                </PerkIcon>
                {row.label}
              </span>
              <span role="cell">
                <bdi>{row.free ?? "—"}</bdi>
              </span>
              <span role="cell" data-plus>
                <bdi>{row.plus}</bdi>
              </span>
            </CompareRow>
          )}
        </For>
      </Compare>

      <SettingsSection title={t`Your feather grows with you`}>
        <Journey>
          <ol>
            <For each={tenure()}>
              {(step) => (
                <li
                  data-reached={months() >= step.months}
                  data-current={currentStep() === step.months}
                  data-next={
                    tenure().find((next) => next.months > months())?.months ===
                    step.months
                  }
                >
                  <DrawnFeather art={step.art} size={44} />
                  <span>{step.label()}</span>
                </li>
              )}
            </For>
          </ol>
        </Journey>
      </SettingsSection>

      <Show when={!plusActive()}>
        <Footer>
          <PinkButton
            type="button"
            onClick={() => openModal({ type: "plus_checkout" })}
          >
            <Trans>Get Feather for {price()}/month</Trans>
          </PinkButton>
          <Fine>
            <Trans>
              {price()} a month, renews automatically until you cancel. Cancel
              any time in Settings, Subscriptions.
            </Trans>
          </Fine>
          <GiftNote>
            <Icon name="gift" size={16} />
            <span>
              <Trans>
                Gift Feather to a friend: one payment, straight onto their
                account, with a note from you. 1 month, 3 months or a year.
              </Trans>
            </span>
          </GiftNote>
        </Footer>
      </Show>

      <Story aria-labelledby="why-plus">
        <StoryHead>
          <DrawnFeather art={currentArt()} size={30} />
          <h3 id="why-plus">
            <Trans>Why Plus exists</Trans>
          </h3>
        </StoryHead>
        <p>
          <Trans>
            Hi! Zrzur is built by one person: me. I write the code, run the
            servers and keep everything working, as a volunteer, in my free
            time.
          </Trans>
        </p>
        <p>
          <Trans>
            So far I have paid for all of it out of my own pocket. Zrzur keeps
            growing, and every new person means more servers, more storage and
            more bandwidth. Plus is how Zrzur keeps up with it.
          </Trans>
        </p>
        <StoryColumns>
          <div>
            <h4>
              <Trans>Where your Plus goes</Trans>
            </h4>
            <ul>
              <li>
                <Icon name="cpu" size={16} />
                <Trans>Servers for messages, calls and streams</Trans>
              </li>
              <li>
                <Icon name="cloud" size={16} />
                <Trans>
                  Storage for the files, pictures and emoji you share
                </Trans>
              </li>
              <li>
                <Icon name="code" size={16} />
                <Trans>Time to build new features and fix bugs</Trans>
              </li>
              <li>
                <Icon name="shield-check" size={16} />
                <Trans>Keeping Zrzur safe for everyone</Trans>
              </li>
            </ul>
          </div>
          <div data-free>
            <h4>
              <Trans>What stays free</Trans>
            </h4>
            <ul>
              <li>
                <Icon name="chats-circle" size={16} />
                <Trans>Chatting with friends and in servers</Trans>
              </li>
              <li>
                <Icon name="phone" size={16} />
                <Trans>Voice and video calls</Trans>
              </li>
              <li>
                <Icon name="house" size={16} />
                <Trans>Creating and running your own servers</Trans>
              </li>
            </ul>
          </div>
        </StoryColumns>
        <Thanks>
          <Icon name="heart" size={16} />
          <Trans>Thank you for helping Zrzur grow.</Trans>
        </Thanks>
      </Story>
    </Page>
  );
}

const PLUS_GRADIENT = "var(--z-premium-gradient)";

/** Main Plus actions */
const PinkButton = styled("button", {
  base: {
    position: "relative",
    overflow: "hidden",
    isolation: "isolate",
    // a light crosses the button when the pointer comes over it
    "&::after": {
      content: '""',
      position: "absolute",
      inset: 0,
      zIndex: -1,
      background:
        "linear-gradient(105deg, transparent 30%, rgb(255 255 255 / 38%) 50%, transparent 70%)",
      transform: "translateX(-120%)",
      transition: "transform .8s ease",
    },
    "&:hover::after": { transform: "translateX(120%)" },
    "@media (prefers-reduced-motion: reduce)": {
      "&::after": { display: "none" },
    },
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    height: "38px",
    padding: "0 18px",
    border: "none",
    borderRadius: "var(--z-radius)",
    fontSize: "14px",
    fontWeight: 600,
    color: "#fff",
    background: PLUS_GRADIENT,
    boxShadow:
      "0 6px 18px color-mix(in srgb, var(--z-premium) 28%, transparent)",
    cursor: "pointer",
    transition: "filter .15s, transform .15s",
    "&:hover": { filter: "brightness(1.08)" },
    "&:active": { transform: "translateY(1px)" },
    "&:focus-visible": {
      outline: "2px solid var(--z-premium-light)",
      outlineOffset: "2px",
    },
  },
});

const Page = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "24px",
    paddingBottom: "32px",
    "--z-icon-color": "var(--z-fg-secondary)",
  },
});

const Hero = styled("section", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "18px",
    padding: "8px 4px 0",
  },
});

/**
 * One stroke of crimson ink under the top, as a quill leaves it: a drop
 * where the nib lands, full in the middle, thinning out to nothing
 */
function InkStroke() {
  const id = `ink${createUniqueId().replace(/[^A-Za-z0-9_-]/g, "")}`;
  return (
    <InkLine aria-hidden="true">
      <svg viewBox="0 0 600 12" preserveAspectRatio="none">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stop-color="#FF6B8E" />
            <stop offset=".35" stop-color="#D92654" />
            <stop offset="1" stop-color="#D92654" stop-opacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M6 6.4C40 3.6 120 3.9 260 4.9C390 5.8 500 6.2 600 6.1C500 6.5 390 7 260 7.4C120 7.9 40 8.6 6 6.4Z"
          fill={`url(#${id})`}
        />
      </svg>
      <span />
    </InkLine>
  );
}

const InkLine = styled("div", {
  base: {
    position: "relative",
    height: "12px",
    marginTop: "4px",
    "& svg": { display: "block", width: "100%", height: "12px" },
    // the drop where the nib first touched
    "& span": {
      position: "absolute",
      insetInlineStart: 0,
      top: "3px",
      width: "6px",
      height: "6px",
      borderRadius: "50%",
      background:
        "radial-gradient(circle at 35% 35%, #FF9AB0, #D92654 60%, #8A0F31)",
    },
    _rtl: { "& svg": { transform: "scaleX(-1)" } },
  },
});

const HeroTop = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "18px",
    color: "var(--z-fg-primary)",
  },
});

const HeroBottom = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "8px",
  },
});

const HeroBadge = styled("div", {
  base: {
    flexShrink: 0,
    display: "grid",
    placeItems: "center",
    filter:
      "drop-shadow(0 8px 18px color-mix(in srgb, var(--z-premium) 40%, transparent))",
  },
});

const HeroTitle = styled("h2", {
  base: {
    fontSize: "clamp(26px, 3vw, 34px)",
    lineHeight: "1.15",
    letterSpacing: "-0.035em",
    fontWeight: 800,
    color: "var(--z-fg-primary)",
    margin: 0,
  },
});

const HeroTagline = styled("p", {
  base: {
    margin: "4px 0 0",
    fontSize: "15px",
    lineHeight: "1.5",
    fontWeight: 600,
    color: "var(--z-premium-text)",
  },
});

const Price = styled("div", {
  base: {
    display: "flex",
    alignItems: "baseline",
    gap: "4px",
    color: "var(--z-fg-secondary)",
    fontSize: "14px",
  },
});

const PriceValue = styled("span", {
  base: {
    fontSize: "28px",
    fontWeight: 700,
    color: "var(--z-fg-primary)",
    fontVariantNumeric: "tabular-nums",
  },
});

const PriceNote = styled("div", {
  base: { fontSize: "13px", color: "var(--z-fg-muted)" },
});

/**
 * The gift button beside the pink one: the same height, corners and type,
 * in a soft pink of the same family instead of a grey of another kind
 * (owner, 2026-12-06: "why two buttons, each its own look?")
 */
const GiftButton = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    height: "38px",
    padding: "0 18px",
    borderRadius: "var(--z-radius)",
    border: "1px solid color-mix(in srgb, var(--z-premium) 40%, transparent)",
    background: "color-mix(in srgb, var(--z-premium) 12%, transparent)",
    color: "var(--z-premium-light, var(--z-premium))",
    "--z-icon-color": "currentColor",
    fontSize: "14px",
    fontWeight: 600,
    cursor: "pointer",
    transition: "background-color .15s, transform .15s",
    "&:hover": {
      background: "color-mix(in srgb, var(--z-premium) 20%, transparent)",
    },
    "&:active": { transform: "translateY(1px)" },
    "&:focus-visible": {
      outline: "2px solid var(--z-premium-light)",
      outlineOffset: "2px",
    },
  },
});

const Actions = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "10px",
    marginTop: "12px",
  },
});

const ActiveLine = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "8px",
    fontWeight: 600,
    color: "var(--z-fg-primary)",
    "--z-icon-color": "var(--z-premium-text)",
    "& svg": {
      filter:
        "drop-shadow(0 3px 8px color-mix(in srgb, var(--z-premium) 40%, transparent))",
    },
  },
});

const ActiveDate = styled("span", {
  base: { fontWeight: 400, color: "var(--z-fg-muted)", fontSize: "13px" },
});

const Fine = styled("p", {
  base: { margin: 0, fontSize: "12px", color: "var(--z-fg-muted)" },
});

const Footer = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "8px",
  },
});

const GiftNote = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-start",
    gap: "8px",
    fontSize: "13px",
    color: "var(--z-fg-secondary)",
    "& .z-icon": {
      flexShrink: 0,
      marginTop: "2px",
      "--z-icon-color": "var(--z-premium-text)",
    },
  },
});

/** An open comparison table with a restrained premium accent. */
/** the tenure feathers in a row, lit up to where you are */
const Journey = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "14px",
    padding: "18px 16px 16px",
    "& ol": {
      margin: 0,
      padding: 0,
      listStyle: "none",
      display: "grid",
      gridTemplateColumns: "repeat(6, minmax(0, 1fr))",
      gap: "8px",
      "@media (max-width: 600px)": {
        gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
      },
    },
    "& li": {
      position: "relative",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "8px",
      fontSize: "12px",
      fontWeight: 600,
      color: "var(--z-fg-muted)",
      textAlign: "center",
    },
    "& li svg": {
      position: "relative",
      zIndex: 1,
      transition: "filter .3s ease, opacity .3s ease, transform .3s ease",
    },
    // feathers not reached yet are only sketched in ink
    "& li[data-reached=false] svg *": {
      fill: "none !important",
      stroke: "var(--z-fg-muted) !important",
      strokeWidth: ".55px !important",
      strokeOpacity: ".55 !important",
      filter: "none !important",
    },
    "& li[data-reached=false] svg": { opacity: 0.75 },
    "& li[data-next=true] svg *": { strokeOpacity: ".9 !important" },
    // the ink trail from one feather to the next
    "& li:not(:first-child)::before": {
      content: '""',
      position: "absolute",
      top: "21px",
      insetInlineEnd: "calc(50% + 26px)",
      width: "calc(100% + 8px - 52px)",
      borderTop:
        "1.5px dashed color-mix(in srgb, var(--z-fg-muted) 50%, transparent)",
    },
    "& li[data-reached=true]:not(:first-child)::before": {
      borderTop: "none",
      height: "2px",
      borderRadius: "2px",
      background: "linear-gradient(90deg, #D92654, #FF6B8E)",
    },
    _rtl: {
      "& li[data-reached=true]:not(:first-child)::before": {
        background: "linear-gradient(270deg, #D92654, #FF6B8E)",
      },
    },
    "@media (max-width: 600px)": {
      "& li:nth-child(4)::before": { display: "none" },
    },
    "& li[data-reached=true]": { color: "var(--z-fg-secondary)" },
    "& li[data-next=true]": { color: "var(--z-fg-secondary)" },
    "& li[data-current=true]": { color: "var(--z-premium-text)" },
    "& li[data-current=true] svg": {
      transform: "translateY(-3px) scale(1.12)",
      filter:
        "drop-shadow(0 6px 14px color-mix(in srgb, var(--z-premium) 45%, transparent))",
    },
    "& li:hover svg": { transform: "translateY(-3px)" },
  },
});

const YearLine = styled("span", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    marginBlockStart: "2px",
    fontSize: "12px",
    fontWeight: 500,
    color: "var(--z-fg-secondary)",
  },
});

/** the year's saving, a small crimson mark */
const Saving = styled("b", {
  base: {
    padding: "1px 7px",
    borderRadius: "var(--z-shape-pill)",
    fontSize: "11px",
    fontWeight: 800,
    color: "#fff",
    background: "var(--z-premium-gradient, #D92654)",
  },
});

/** a perk's icon: the app's own line icon, all in the one Plus colour */
const PerkIcon = styled("span", {
  base: {
    display: "grid",
    placeItems: "center",
    // the same slot for line icons and the drawn badge, so text lines up
    width: "24px",
    height: "24px",
    "--z-icon-color": "var(--z-premium-text)",
  },
});

/**
 * Free next to Feather, in the settings card's one colour (owner,
 * 2026-12-06: the section all one colour, no coloured band, no capitals)
 */
const Compare = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    borderRadius: "var(--z-shape-card, calc(var(--z-radius, 10px) + 4px))",
    border: "1px solid var(--z-card-border, var(--z-border-soft))",
    background: "var(--z-card-bg)",
    overflow: "hidden",
  },
});

const CompareRow = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) 120px 140px",
    alignItems: "center",
    minHeight: "52px",
    paddingInline: "16px 8px",
    "@media (max-width: 600px)": {
      gridTemplateColumns: "minmax(0, 1fr) 80px 100px",
    },
    "&:not(:last-child)": {
      borderBottom: "1px solid var(--z-card-border, var(--z-border-soft))",
    },
    "& > span": {
      padding: "8px",
      fontSize: "13px",
      textAlign: "center",
      color: "var(--z-fg-muted)",
      fontVariantNumeric: "tabular-nums",
    },
    "& > span[role=rowheader]": {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      paddingInlineStart: 0,
      textAlign: "start",
      fontSize: "14px",
      fontWeight: 600,
      color: "var(--z-fg-primary)",
    },
    "& > span[data-plus]": {
      fontSize: "14px",
      fontWeight: 700,
      color: "var(--z-fg-primary)",
      "--z-icon-color": "var(--z-premium-text)",
    },
    "&[data-head]": { minHeight: "40px" },
    "&[data-head] > span": {
      fontSize: "12px",
      fontWeight: 600,
      color: "var(--z-fg-muted)",
    },
    "&[data-head] > span[data-plus]": { color: "var(--z-premium-text)" },
  },
});

/** why Plus exists, a short note from the person who makes Zrzur */
const Story = styled("section", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    marginTop: "8px",
    padding: "22px 4px 0",
    // the same quill line as under the top, fading out at both ends
    borderTop: "1px solid transparent",
    borderImage:
      "linear-gradient(90deg, transparent, color-mix(in srgb, var(--z-premium) 55%, transparent), transparent) 1",
    "& > p": {
      margin: 0,
      maxWidth: "64ch",
      fontSize: "14px",
      lineHeight: "1.7",
      color: "var(--z-fg-secondary)",
    },
  },
});

const StoryHead = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    "& h3": {
      margin: 0,
      fontSize: "18px",
      fontWeight: 800,
      letterSpacing: "-0.01em",
      color: "var(--z-premium-text)",
    },
  },
});

/** where the money goes, next to what never costs anything */
const StoryColumns = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: "24px",
    marginTop: "6px",
    "@media (max-width: 600px)": { gridTemplateColumns: "minmax(0, 1fr)" },
    "& h4": {
      margin: "0 0 10px",
      fontSize: "13px",
      fontWeight: 700,
      color: "var(--z-fg-primary)",
    },
    "& ul": {
      margin: 0,
      padding: 0,
      listStyle: "none",
      display: "flex",
      flexDirection: "column",
      gap: "9px",
    },
    "& li": {
      display: "flex",
      alignItems: "flex-start",
      gap: "9px",
      fontSize: "13px",
      lineHeight: "1.5",
      color: "var(--z-fg-secondary)",
    },
    "& li .z-icon": {
      flexShrink: 0,
      marginTop: "1px",
      "--z-icon-color": "var(--z-premium-text)",
    },
    "& [data-free] li .z-icon": { "--z-icon-color": "#3FB68B" },
  },
});

const Thanks = styled("p", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    margin: "6px 0 0",
    fontSize: "14px",
    fontWeight: 700,
    color: "var(--z-fg-primary)",
    "& .z-icon": { "--z-icon-color": "var(--z-premium)" },
  },
});
