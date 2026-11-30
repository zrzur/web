import { For, JSX, Show, createUniqueId } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import {
  billingOverview,
  billingPlans,
  formatMegabytes,
  formatPrice,
  plusActive,
  plusYear,
} from "@revolt/client/billing";
import { useTime } from "@revolt/i18n";
import { useModals } from "@revolt/modal";
import { Button } from "@revolt/ui";
import { BadgeMark } from "@revolt/ui/components/features/profiles/badges/BadgeMark";
import { DrawnFeather } from "@revolt/ui/icons/DrawnFeather";
import { Icon } from "@revolt/ui/icons/Icon";
import { type PerkArtName, PerkArt } from "@revolt/ui/icons/PerkArt";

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

  const perks = (): {
    icon: PerkArtName | "feather";
    hue: string;
    title: string;
  }[] => [
    {
      icon: "scroll",
      hue: "#FF5BA8",
      title: t`${plans().plus.message_length} character messages`,
    },
    {
      icon: "plane",
      hue: "#64A9FF",
      title: t`${mb(plans().plus.attachments)} uploads`,
    },
    {
      icon: "screen",
      hue: "#A890FF",
      title: t`${stream(plans().plus)} screen share`,
    },
    ...(plans().hq_lounge
      ? [
          {
            icon: "chats" as PerkArtName,
            hue: "#6FE0C4",
            title: t`The Feather lounge in Zrzur HQ`,
          },
        ]
      : []),
    {
      icon: "feather",
      hue: "#E0A93A",
      title: t`${plans().plus_free_supercharges} free Wing`,
    },
    {
      icon: "seal",
      hue: "#D92654",
      title: t`Feather badge`,
    },
    {
      icon: "shield",
      hue: "#3FB68B",
      title: t`Priority review`,
    },
  ];

  const rows = (): {
    label: string;
    free: JSX.Element;
    plus: JSX.Element;
  }[] => [
    {
      label: t`Message length`,
      free: String(plans().free.message_length),
      plus: String(plans().plus.message_length),
    },
    {
      label: t`Uploads`,
      free: mb(plans().free.attachments),
      plus: mb(plans().plus.attachments),
    },
    {
      label: t`Screen share`,
      free: stream(plans().free),
      plus: stream(plans().plus),
    },
    {
      label: t`Wings`,
      free: t`Paid`,
      plus: t`${plans().plus_free_supercharges} included`,
    },
    {
      label: t`Feather badge`,
      free: t`No badge`,
      plus: t`Yes, hide it any time`,
    },
    {
      label: t`Discover review`,
      free: t`Normal queue`,
      plus: t`First in line`,
    },
    {
      label: t`Price`,
      free: formatPrice(0, plans().currency, locale()),
      plus: (
        <>
          {t`${price()}/month`}
          <Show when={plusYear()}>
            <YearLine>
              {t`or ${yearPrice()} a year`}
              <Saving>−{plusYear()!.saving}%</Saving>
            </YearLine>
          </Show>
        </>
      ),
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
                <PriceNote>
                  <Trans>Cancel any time</Trans>
                </PriceNote>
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
                  <Button
                    size="md"
                    variant="tonal"
                    onPress={() => openModal({ type: "gift_plus" })}
                  >
                    <Icon name="gift" size={16} />
                    <Trans>Gift Feather to a friend</Trans>
                  </Button>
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
              <Button
                size="md"
                variant="tonal"
                onPress={() => openModal({ type: "gift_plus" })}
              >
                <Icon name="gift" size={16} />
                <Trans>Gift Feather to a friend</Trans>
              </Button>
            </Actions>
          </Show>
        </HeroBottom>
        <InkStroke />
      </Hero>

      <Perks>
        <For each={perks()}>
          {(perk) => (
            <Perk>
              <PerkHead>
                <PerkMark aria-hidden="true" style={{ "--hue": perk.hue }}>
                  <Show
                    when={perk.icon === "feather"}
                    fallback={
                      <PerkArt name={perk.icon as PerkArtName} size={38} />
                    }
                  >
                    <DrawnFeather tone="gold" size={38} />
                  </Show>
                </PerkMark>
                <PerkTitle>{perk.title}</PerkTitle>
              </PerkHead>
            </Perk>
          )}
        </For>
      </Perks>

      <Journey aria-label={t`Your feather grows with you`}>
        <h3>
          <Trans>Your feather grows with you</Trans>
        </h3>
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

      <Compare>
        <thead>
          <tr>
            <th scope="col">
              <Trans>Perk</Trans>
            </th>
            <th scope="col">
              <Trans>Free</Trans>
            </th>
            <th scope="col" data-plus>
              <span>
                <BadgeMark id="plus" size="xs" />
                <Trans>Feather</Trans>
              </span>
            </th>
          </tr>
        </thead>
        <tbody>
          <For each={rows()}>
            {(row) => (
              <tr>
                <th scope="row">{row.label}</th>
                <td>
                  <bdi>{row.free}</bdi>
                </td>
                <td data-plus>
                  <bdi>{row.plus}</bdi>
                </td>
              </tr>
            )}
          </For>
        </tbody>
      </Compare>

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
    borderRadius: "10px",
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

/** Open columns separate benefits with fine rules. */
/** the perks, an open list: no cards round them */
const Perks = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    columnGap: "32px",
    padding: "4px 8px",
    "@media (max-width: 600px)": { gridTemplateColumns: "minmax(0, 1fr)" },
  },
});

const Perk = styled("div", {
  base: {
    "&:hover svg": { transform: "rotate(-6deg) translateY(-2px)" },
    "@media (prefers-reduced-motion: reduce)": {
      "&:hover svg": { transform: "none" },
    },
    display: "flex",
    flexDirection: "column",
    gap: "14px",
    padding: "10px 0",
  },
});

const PerkHead = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    color: "var(--z-fg-primary)",
  },
});

/** Icons stand alone, with an explicit color that bypasses global tinting. */
/** each perk's icon in its own Zrzur colour, standing on its own */
const PerkMark = styled("div", {
  base: {
    flexShrink: 0,
    display: "grid",
    placeItems: "center",
    width: "44px",
    height: "44px",
    // a soft glow of the perk's own colour behind its drawing
    background:
      "radial-gradient(closest-side, color-mix(in srgb, var(--hue) 22%, transparent), transparent)",
    transition: "transform .25s ease",
    "& svg": { transition: "transform .25s ease" },
  },
});

const PerkTitle = styled("h3", {
  base: {
    margin: 0,
    fontWeight: 700,
    fontSize: "15px",
    lineHeight: "22px",
  },
});

/** An open comparison table with a restrained premium accent. */
/** the tenure feathers in a row, lit up to where you are */
const Journey = styled("section", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "14px",
    padding: "4px 8px",
    "& h3": {
      margin: 0,
      fontSize: "15px",
      fontWeight: 700,
      color: "var(--z-fg-primary)",
    },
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
    borderRadius: "999px",
    fontSize: "11px",
    fontWeight: 800,
    color: "#fff",
    background: "var(--z-premium-gradient, #D92654)",
  },
});

const Compare = styled("table", {
  base: {
    width: "100%",
    borderCollapse: "separate",
    borderSpacing: 0,
    tableLayout: "fixed",
    fontSize: "13px",
    "& th, & td": {
      padding: "12px clamp(8px, 2vw, 16px)",
      overflowWrap: "break-word",
      // long German words break with a hyphen, not in the middle
      hyphens: "auto",
      textAlign: "start",
      borderBottom: "1px solid var(--z-border-subtle)",
    },
    "& tbody tr:last-child th, & tbody tr:last-child td": {
      borderBottom: "none",
    },
    "& tbody tr:hover th, & tbody tr:hover td:not([data-plus])": {
      background: "rgb(255 255 255 / 2%)",
    },
    "& thead th": {
      fontSize: "12px",
      fontWeight: 700,
      color: "var(--z-fg-muted)",
    },
    "& thead th[data-plus]": {
      color: "var(--z-premium-text)",
      fontSize: "13px",
      borderBottom: "2px solid var(--z-premium)",
    },
    "& thead th[data-plus] span": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
    },
    "& tbody th": { fontWeight: 600, color: "var(--z-fg-primary)" },
    "& td": { color: "var(--z-fg-secondary)" },
    "& td[data-plus]": {
      color: "var(--z-fg-primary)",
      fontWeight: 700,

      borderBottomColor:
        "color-mix(in srgb, var(--z-premium) 18%, transparent)",
    },
    "& thead th[data-plus], & td[data-plus]": { width: "34%" },
  },
});
