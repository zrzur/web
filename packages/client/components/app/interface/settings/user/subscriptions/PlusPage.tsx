import { For, JSX, Show } from "solid-js";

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
import { type IconName, Icon } from "@revolt/ui/icons/Icon";

import { useSettingsNavigation } from "../../Settings";

import { TestModeNotice, billingNoticeShown } from "./TestModeNotice";

/** The colour of a perk's tile, from Zrzur's palette */
function perkHue(icon: string, index: number) {
  const byIcon: Record<string, string> = {
    "text-aa": "#FF5BA8",
    "upload-simple": "#64A9FF",
    "monitor-arrow-up": "#A890FF",
    "chats-circle": "#6FE0C4",
    feather: "#E0A93A",
    "seal-check": "#D92654",
    "shield-check": "#3FB68B",
  };
  const fallback = ["#FF5BA8", "#64A9FF", "#A890FF", "#E0A93A", "#D92654"];
  return byIcon[icon] ?? fallback[index % fallback.length];
}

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
  const yearPrice = () =>
    formatPrice(plusYear()?.price ?? 0, plans().currency, locale());
  const mb = (bytes: number) => formatMegabytes(bytes, locale());
  const stream = (limits: {
    video_resolution: number[];
    video_framerate: number;
  }) => `${limits.video_resolution[1]}p ${limits.video_framerate} fps`;
  const subscription = () => billingOverview()?.plus;

  const perks = (): {
    icon: IconName | "feather";
    title: string;
  }[] => [
    {
      icon: "text-aa",
      title: t`${plans().plus.message_length} character messages`,
    },
    {
      icon: "upload-simple",
      title: t`${mb(plans().plus.attachments)} uploads`,
    },
    {
      icon: "monitor-arrow-up",
      title: t`${stream(plans().plus)} screen share`,
    },
    ...(plans().hq_lounge
      ? [
          {
            icon: "chats-circle" as IconName,
            title: t`The Feather lounge in Zrzur HQ`,
          },
        ]
      : []),
    {
      icon: "feather",
      title: t`${plans().plus_free_supercharges} free Wing`,
    },
    {
      icon: "seal-check",
      title: t`Feather badge`,
    },
    {
      icon: "shield-check",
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
          <HeroArt aria-hidden="true">
            <DrawnFeather tone="white" size={190} />
            <Sparkle style={{ top: "18%", "inset-inline-start": "6%" }} delay={0} size={14} />
            <Sparkle style={{ top: "52%", "inset-inline-end": "-4%" }} delay={900} size={10} />
            <Sparkle style={{ top: "78%", "inset-inline-start": "18%" }} delay={1700} size={8} />
          </HeroArt>
          <HeroBadge aria-hidden="true">
            <BadgeMark id="plus" size="lg" />
          </HeroBadge>
          <HeroTitle>
            <Trans>Zrzur Feather</Trans>
          </HeroTitle>
          <HeroTagline>
            <Trans>For the people who keep Zrzur flying.</Trans>
          </HeroTagline>
          <HeroLead>
            <Trans>
              Everything you need to talk is free, and stays free. Feather gives
              you bigger files, sharper streams and longer messages, and pays
              for the servers everyone else uses too.
            </Trans>
          </HeroLead>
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
              <Icon name="check-circle" size={18} />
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
      </Hero>

      <Perks>
        <For each={perks()}>
          {(perk, index) => (
            <Perk>
              <PerkHead>
                <PerkMark
                  aria-hidden="true"
                  data-feather={perk.icon === "feather"}
                  style={{ "--hue": perkHue(perk.icon, index()) }}
                >
                  <Show
                    when={perk.icon === "feather"}
                    fallback={<Icon name={perk.icon as IconName} size={18} />}
                  >
                    <DrawnFeather tone="gold" size={28} />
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

/** One premium surface, with quieter supporting cards below. */
const Hero = styled("section", {
  base: {
    overflow: "hidden",
    borderRadius: "22px",
    background: "var(--z-bg-raised)",
    boxShadow: "0 12px 36px rgb(0 0 0 / 12%)",
    border:
      "1px solid color-mix(in srgb, var(--z-premium) 28%, var(--z-border-subtle))",
  },
});

const HeroTop = styled("div", {
  base: {
    position: "relative",
    isolation: "isolate",
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "12px",
    padding: "32px",
    paddingInlineEnd: "180px",
    color: "var(--z-fg-primary)",
    background:
      "radial-gradient(ellipse at 100% 0%, color-mix(in srgb, var(--z-premium) 26%, transparent), transparent 65%), var(--z-bg-raised)",
    "@media (max-width: 600px)": { padding: "24px", paddingInlineEnd: "24px" },
  },
});

const HeroArt = styled("div", {
  base: {
    position: "absolute",
    insetInlineEnd: "24px",
    top: "26px",
    width: "150px",
    height: "200px",
    pointerEvents: "none",
    transform: "rotate(14deg)",
    transformOrigin: "30% 90%",
    transition: "transform .9s cubic-bezier(.3, 1.4, .5, 1)",
    filter:
      "drop-shadow(0 12px 20px color-mix(in srgb, var(--z-premium) 15%, transparent))",
    // a breath of air when the pointer comes near
    "section:hover > div > &": { transform: "rotate(8deg) translateY(-4px)" },
    "@media (prefers-reduced-motion: reduce)": {
      transition: "none",
      "section:hover > div > &": { transform: "rotate(14deg)" },
    },
    "@media (max-width: 600px)": {
      width: "60px",
      height: "76px",
      top: "20px",
      insetInlineEnd: "20px",
      "& svg": { width: "60px", height: "76px" },
    },
  },
});

const HeroBottom = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "8px",
    padding: "22px 32px 26px",
    borderTop: "1px solid var(--z-border-subtle)",
    background: "color-mix(in srgb, var(--z-bg-input) 35%, transparent)",
    "@media (max-width: 600px)": { padding: "20px 24px" },
  },
});

/** the Feather badge above the title */
const HeroBadge = styled("div", {
  base: {
    marginBottom: "4px",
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
    margin: 0,
    fontSize: "16px",
    lineHeight: "1.5",
    fontWeight: 600,
    color: "var(--z-premium-text)",
  },
});

const HeroLead = styled("p", {
  base: {
    margin: "4px 0 0",
    maxWidth: "54ch",
    color: "var(--z-fg-secondary)",
    fontSize: "14px",
    lineHeight: "21px",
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
    "& svg": { color: "var(--z-premium-text)" },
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
    display: "flex",
    flexDirection: "column",
    gap: "14px",
    padding: "14px 0",
    borderBottom: "1px solid var(--z-border-subtle)",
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
    width: "28px",
    height: "28px",
    color: "var(--hue)",
    "--z-icon-color": "var(--hue)",
    "& svg": {
      filter: "drop-shadow(0 0 10px color-mix(in srgb, var(--hue) 45%, transparent))",
    },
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
      filter: "grayscale(1) brightness(.7)",
      opacity: 0.5,
      transition: "filter .3s ease, opacity .3s ease, transform .3s ease",
    },
    "& li[data-reached=true]": { color: "var(--z-fg-secondary)" },
    "& li[data-reached=true] svg": { filter: "none", opacity: 1 },
    "& li[data-current=true]": { color: "var(--z-premium-text)" },
    "& li[data-current=true] svg": {
      transform: "translateY(-3px) scale(1.12)",
      filter: "drop-shadow(0 6px 14px color-mix(in srgb, var(--z-premium) 45%, transparent))",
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


/**
 * A small four-pointed glint beside the hero feather that twinkles slowly
 * (still for people who turned motion off)
 */
function Sparkle(props: {
  style: Record<string, string>;
  delay: number;
  size: number;
}) {
  const twinkle = (element: SVGSVGElement) => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    requestAnimationFrame(() =>
      element.animate?.(
        [
          { opacity: 0.15, transform: "scale(.6) rotate(0deg)" },
          { opacity: 1, transform: "scale(1) rotate(45deg)", offset: 0.5 },
          { opacity: 0.15, transform: "scale(.6) rotate(90deg)" },
        ],
        {
          duration: 3200,
          delay: props.delay,
          iterations: Infinity,
          easing: "ease-in-out",
        },
      ),
    );
  };
  return (
    <svg
      ref={twinkle}
      width={props.size}
      height={props.size}
      viewBox="0 0 24 24"
      style={{ position: "absolute", opacity: 0.6, ...props.style }}
    >
      <path
        d="M12 0C12.9 7.8 16.2 11.1 24 12C16.2 12.9 12.9 16.2 12 24C11.1 16.2 7.8 12.9 0 12C7.8 11.1 11.1 7.8 12 0Z"
        fill="#FFE3EA"
      />
    </svg>
  );
}
