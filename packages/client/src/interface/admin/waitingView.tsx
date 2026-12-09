import {
  For,
  Resource,
  Show,
  createEffect,
  createResource,
  on,
  onCleanup,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useNavigate } from "@revolt/routing";

import { type SectionProps, can, changesMade, useStaff } from "./kit";
import type { SectionId } from "./sections";

/** `label` is read when shown, so it follows a change of language */
export type Count = { section: SectionId; label: () => string; count: number };

/**
 * What waits for the person, from the lists their rank may read. A list
 * they may not read is left out, never guessed. Counted again every
 * minute while the panel is open.
 */
export function useWaiting(props: SectionProps): Resource<Count[]> {
  const { t } = useLingui();
  const staff = useStaff(props);

  const [counts, { refetch }] = createResource(
    () => (props.permissions?.length ? props.permissions : false),
    async () => {
      const jobs: Promise<Count | undefined>[] = [];
      const add = (
        ok: boolean,
        section: SectionId,
        label: () => string,
        load: () => Promise<number>,
      ) => {
        if (!ok) return;
        jobs.push(
          load()
            .then((count) => ({ section, label, count }))
            .catch(() => undefined),
        );
      };
      add(
        can(props, "platform.support.read"),
        "tickets",
        () => t`Tickets waiting for an answer`,
        async () =>
          (await staff.tickets({ status: "Open" })).filter((x) => x.waiting)
            .length,
      );
      add(
        can(props, "platform.reports.read"),
        "reports",
        () => t`Open reports`,
        async () =>
          (
            await staff.cases({
              status: "Submitted,Queued,UnderReview,MoreInfoRequired,Escalated",
            })
          ).cases.length,
      );
      add(
        can(props, "platform.reports.resolve"),
        "reports",
        () => t`Appeals`,
        async () => (await staff.appeals("Pending")).length,
      );
      add(
        can(props, "platform.reviews.bots") &&
          can(props, "platform.servers.read"),
        "bots",
        () => t`Bots to verify`,
        async () => (await staff.verifications("Pending")).length,
      );
      add(
        can(props, "platform.reviews.discover") &&
          can(props, "platform.servers.read"),
        "discover",
        () => t`Discover requests`,
        async () => (await staff.discover()).length,
      );
      add(
        can(props, "platform.reviews.designs"),
        "designs",
        () => t`Designs to review`,
        async () => {
          const q = await staff.reviewQueue();
          return q.pending.length + q.revisions.length;
        },
      );
      add(
        can(props, "platform.badges.manage"),
        "badges",
        () => t`Badge applications`,
        async () => (await staff.applications()).length,
      );
      const done = await Promise.all(jobs);
      return done.filter((c): c is Count => !!c);
    },
  );
  createEffect(on(changesMade, () => void refetch(), { defer: true }));
  const every = setInterval(() => void refetch(), 60_000);
  onCleanup(() => clearInterval(every));
  return counts;
}

/** How many wait in one section of the menu */
export function waitingIn(counts: Count[] | undefined, section: SectionId) {
  return (counts ?? [])
    .filter((c) => c.section === section)
    .reduce((sum, c) => sum + c.count, 0);
}

/** The cards on the overview: what waits, each opening its section */
export function WaitingFor(props: { counts: Resource<Count[]> }) {
  const navigate = useNavigate();
  const counts = () => props.counts.latest;

  return (
    <Show when={counts()?.length}>
      <Box data-testid="admin-waiting">
        <h2>
          <Trans>Waiting for you</Trans>
        </h2>
        <div>
          <For each={counts()}>
            {(c) => (
              <button
                type="button"
                data-zero={c.count === 0 ? "" : undefined}
                onClick={() => navigate(`/admin/${c.section}`)}
              >
                <strong>{c.count}</strong>
                <span>{c.label()}</span>
              </button>
            )}
          </For>
        </div>
      </Box>
    </Show>
  );
}

const Box = styled("section", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    "& h2": { fontSize: "16px", fontWeight: 700, margin: 0 },
    "& > div": {
      display: "grid",
      gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
      gap: "10px",
    },
    "& button": {
      display: "flex",
      flexDirection: "column",
      alignItems: "flex-start",
      gap: "4px",
      padding: "14px 16px",
      borderRadius: "14px",
      border:
        "1px solid color-mix(in srgb, var(--z-status-warning) 45%, transparent)",
      background:
        "color-mix(in srgb, var(--z-status-warning) 10%, var(--z-box-solid))",
      color: "var(--z-fg-primary)",
      cursor: "pointer",
      textAlign: "start",
      _hover: { filter: "brightness(1.05)" },
    },
    "& button[data-zero]": {
      borderColor: "var(--z-border-subtle)",
      background: "var(--z-card-bg)",
      color: "var(--z-fg-muted)",
    },
    "& strong": { fontSize: "24px", fontWeight: 700 },
    "& span": { fontSize: "13px" },
  },
});
