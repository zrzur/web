import { Trans, useLingui } from "@lingui/solid/macro";
import { JSX, Show, createSignal, onCleanup, onMount } from "solid-js";
import { styled } from "styled-system/jsx";

import { useInstance } from "@revolt/instance";
import Instance from "@revolt/instance/Instance";
import { Button, Symbol, Text } from "@revolt/ui";

/**
 * Status / support URLs — off until Zrzur operates these services.
 * Empty disables probing upstream Stoat status infrastructure.
 */
const STATUS_PAGE_URL = "";
const STATUS_API_URL = "";

/**
 * How long to wait for a proper connection before asking the status API
 */
const STATUS_PROBE_DELAY = 5_000;

/**
 * How long to wait before showing troubleshooting advice if an incident has not been reported by the status API yet
 */
const TROUBLESHOOTING_DELAY = 6_000;

/**
 * Partial API response we care about
 */
type StatusResponse = {
  status?: {
    current_incident_impact?: string;
    active_incidents?: {
      title: string;
      status: string;
      incident_at: string;
    }[];
  };
};

/**
 * Loading screen shown while the client connects for the first time.
 *
 * If the connection does not succeed within {@link STATUS_PROBE_DELAY}, and we
 * are on an eligible origin, the status API is queried and any ongoing incident
 * is shown so the user knows the outage isn't on their end.
 *
 * If it still has not connected after {@link TROUBLESHOOTING_DELAY}, one quiet
 * line says Zrzur is reconnecting; it keeps trying by itself.
 */
export function LoadingScreen(props: { isOfficial?: boolean }) {
  const instance = useInstance() as Instance | undefined;
  const { t } = useLingui();

  const [notice, setNotice] = createSignal<
    | { type: "incident"; impact: string; title: string }
    | { type: "troubleshooting" }
  >();

  /**
   * Label for a status impact level
   */
  const impactLabel = (impact: string) => {
    switch (impact) {
      case "operational":
        return t`All Systems Operational`;
      case "degraded_performance":
        return t`Degraded Performance`;
      case "partial_outage":
        return t`Partial Outage`;
      case "major_outage":
        return t`Major Outage`;
      case "maintenance":
        return t`Ongoing Maintenance`;
      default:
        return t`Unknown`;
    }
  };

  onMount(() => {
    const controller = new AbortController();

    // Check the status API for an ongoing incident (disabled until Zrzur status exists).
    const statusTimer = setTimeout(async () => {
      if (!STATUS_API_URL) return;
      if (!props.isOfficial && !instance?.isOfficial) return;
      try {
        const res = await fetch(STATUS_API_URL, { signal: controller.signal });
        const data = (await res.json()) as StatusResponse;

        const impact = data?.status?.current_incident_impact;
        const active = (data.status?.active_incidents ?? []).filter(
          (i) => i.status !== "recovered",
        );

        if (impact && impact !== "operational" && active.length) {
          const newest = active.reduce((a, b) =>
            Date.parse(b.incident_at) > Date.parse(a.incident_at) ? b : a,
          );

          setNotice({ type: "incident", impact, title: newest.title });
        }
      } catch {
        // the troubleshooting timer handles this case
      }
    }, STATUS_PROBE_DELAY);

    // Still no incident so try troubleshooting
    const troubleshootingTimer = setTimeout(() => {
      setNotice((prev) => prev ?? { type: "troubleshooting" });
    }, TROUBLESHOOTING_DELAY);

    onCleanup(() => {
      clearTimeout(statusTimer);
      clearTimeout(troubleshootingTimer);
      controller.abort();
    });
  });

  return (
    <Base>
      {/* the mark alone, breathing calmly, as the desktop app starts (still
          under reduced motion) */}
      <Spinner
        role="progressbar"
        aria-label={t`Loading`}
        style={{
          "--mark": `url("${import.meta.env.BASE_URL}brand/mark-white.svg")`,
        }}
      />

      <Show when={notice()} keyed>
        {(current) =>
          current.type === "incident" ? (
            <NoticeContent
              symbol={
                current.impact === "maintenance"
                  ? "build"
                  : "running_with_errors"
              }
              fill={current.impact === "maintenance"}
              label={impactLabel(current.impact)}
              title={current.title}
              url={STATUS_PAGE_URL}
              action={<Trans>View status page</Trans>}
            />
          ) : (
            // a slow or missing connection: one quiet line under the moving
            // logo, no panel (owner, 2026-12-06). Zrzur keeps trying.
            <Quiet role="status">{t`Zrzur is reconnecting…`}</Quiet>
          )
        }
      </Show>
    </Base>
  );
}

/**
 * A notice that can be shown below the loading spinner
 */
function NoticeContent(props: {
  symbol: string;
  fill?: boolean;
  label: JSX.Element;
  title: JSX.Element;
  url: string;
  action: JSX.Element;
}) {
  return (
    <Notice>
      <Header>
        <Impact>
          <Symbol fill={props.fill} size={28}>
            {props.symbol}
          </Symbol>
          <Text class="label" size="large">
            {props.label}
          </Text>
        </Impact>
        <Text class="title" size="medium">
          {props.title}
        </Text>
      </Header>
      <Show when={props.url}>
        <Button
          variant="text"
          onPress={() =>
            window.open(props.url, "_blank", "noopener,noreferrer")
          }
        >
          {props.action}
        </Button>
      </Show>
    </Notice>
  );
}

/**
 * Full-height container that keeps the spinner centred
 */
const Base = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    flexGrow: 1,
    minHeight: 0,
    alignItems: "center",
    justifyContent: "center",
    height: "100%",
  },
});

/**
 * Fixed size wrapper so the spinner does not stretch inside the flex column
 */
const Spinner = styled("div", {
  base: {
    flexShrink: 0,
    width: "72px",
    height: "72px",
    background: "var(--z-header-primary, #fff)",
    maskImage: "var(--mark)",
    maskRepeat: "no-repeat",
    maskPosition: "center",
    maskSize: "contain",
    animation: "zMarkBreath 2200ms ease-in-out infinite",
    _motionReduce: { animation: "none" },
    "[data-reduce-motion] &": { animation: "none" },
  },
});

/** The line under the logo while Zrzur keeps trying */
const Quiet = styled("p", {
  base: {
    position: "absolute",
    top: "calc(50% + 52px)",
    insetInline: 0,
    margin: 0,
    textAlign: "center",
    fontSize: "14px",
    fontWeight: 500,
    color: "var(--z-fg-muted, var(--md-sys-color-on-surface-variant))",
  },
});

/**
 * Incident notice
 */
const Notice = styled("div", {
  base: {
    position: "absolute",
    top: "calc(50% + 48px)",
    insetInline: 0,

    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "var(--gap-lg)",
    textAlign: "center",
    maxWidth: "42ch",
    marginInline: "auto",
    paddingInline: "var(--gap-lg)",
    color: "var(--md-sys-color-on-surface-variant)",
  },
});

/**
 * Impact level and title
 */
const Header = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "var(--gap-md)",
  },
});

/**
 * Current incident impact level with symbol
 */
const Impact = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "var(--gap-md)",
    letterSpacing: "0.05em",
    color: "var(--md-sys-color-on-surface-variant)",
  },
});
