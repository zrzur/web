import { For, Show, createMemo, createSignal } from "solid-js";

import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { Icon } from "@revolt/ui/icons/Icon";

import { FloatingSelect } from "@revolt/ui/components/design/FloatingSelect";
import { MenuItem } from "@revolt/ui/components/design/Menu";
import type { LadderRank, PanelAccess, RankSection } from "./adminApi";
import {
  type SectionProps,
  ActionButton,
  Buttons,
  Loaded,
  Muted,
  Tabs,
  fileUrl,
  useActions,
  useLoad,
  useStaff,
} from "./kit";
import { Avatar, Box } from "./page";
import { Field, RankPill, useRankName } from "./parts";
import { useSectionName } from "./sectionNames";
import {
  type SectionId,
  GROUP_ORDER,
  SECTIONS,
  visibleSections,
} from "./sections";
import { PersonPicker } from "./serverParts";
import type { UserRow } from "./staffApi";

/*
 * Team and ranks (owner, 2026-12-03): how ranks are given, the rules of
 * each, which part of the panel each one sees, and who holds what. The
 * owner sees and changes everything; each rank sees only its part. Every
 * change is checked again by the server.
 */

type Tab = "ranks" | "compare" | "members" | "change";

const SECTION_ORDER: RankSection[] = [
  "leadership",
  "safety",
  "support",
  "review",
  "engineering",
  "community",
];

export function RanksSection(props: SectionProps & { access: PanelAccess }) {
  const { t } = useLingui();
  const [tab, setTab] = createSignal<Tab>("ranks");
  const [feed, reload] = useLoad(
    props,
    () => true,
    () => props.api.ranks(),
  );
  const leads = () => props.access.owner || props.access.founder;
  const mine = () => props.access.ranks.map((r) => r.key);

  /** Ranks this person may give or take */
  const givable = (rank: LadderRank) =>
    rank.assignable &&
    (leads() ||
      (rank.who_grants ?? []).some((giver) => mine().includes(giver)));

  const canChange = () =>
    leads() || (feed.latest?.ladder ?? []).some((rank) => givable(rank));

  return (
    <>
      <Tabs
        value={tab()}
        onChange={setTab}
        tabs={[
          { id: "ranks", label: t`Ranks and rules` },
          { id: "compare", label: t`What each rank sees` },
          {
            id: "members",
            label: t`Team members`,
            count: feed.latest?.members.length,
          },
          ...(canChange()
            ? [{ id: "change" as const, label: t`Give or take` }]
            : []),
        ]}
      />
      {/* not keyed: a reload after a change keeps the page and its "Done" line */}
      <Show
        when={feed.latest}
        fallback={<Loaded data={feed}>{() => <></>}</Loaded>}
      >
        <Show when={tab() === "ranks"}>
          <Ladder ladder={feed.latest!.ladder} members={feed.latest!.members} />
        </Show>
        <Show when={tab() === "compare"}>
          <Compare ladder={feed.latest!.ladder} />
        </Show>
        <Show when={tab() === "members"}>
          <Members {...props} feed={feed.latest!} />
        </Show>
        <Show when={tab() === "change" && canChange()}>
          <Change
            {...props}
            ladder={feed.latest!.ladder.filter(givable)}
            leads={leads()}
            onChanged={reload}
          />
        </Show>
      </Show>
    </>
  );
}

function useSectionTitle() {
  const { t } = useLingui();
  return (section: RankSection) =>
    ({
      leadership: t`Leadership`,
      safety: t`Trust & Safety`,
      support: t`Support`,
      review: t`Reviews`,
      engineering: t`Developers`,
      community: t`Community and translation`,
    })[section];
}

function sectionOf(rank: LadderRank): RankSection {
  return (
    rank.section ?? (rank.key === "leadership" ? "leadership" : "leadership")
  );
}

/** The ladder, grouped, with the rules of each rank */
function Ladder(props: {
  ladder: LadderRank[];
  members: { user: string; ranks: string[] }[];
}) {
  const { t } = useLingui();
  const rankName = useRankName();
  const title = useSectionTitle();
  const sectionName = useSectionName();
  const [open, setOpen] = createSignal<string>();

  const groups = createMemo(() =>
    SECTION_ORDER.map((section) => ({
      section,
      ranks: props.ladder
        .filter((rank) => sectionOf(rank) === section)
        .sort((a, b) => a.level - b.level),
    })).filter((g) => g.ranks.length),
  );
  const holders = (key: string) =>
    props.members.filter((m) => m.ranks.includes(key)).length;
  const giverName = (key: string) => {
    if (key === "owner") return <Trans>Owner</Trans>;
    const rank = props.ladder.find((r) => r.key === key);
    return rank ? rankName(rank) : key;
  };
  const sees = (rank: LadderRank) =>
    visibleSections(rank.permissions ?? [], false);

  return (
    <>
      <Box title={<Trans>How ranks work</Trans>}>
        <Rules>
          <li>
            <Trans>
              The owner sees and changes everything. Every other rank sees only
              the parts of the panel its work needs.
            </Trans>
          </li>
          <li>
            <Trans>
              Open ranks can be applied for and are given by Leadership or the
              head of their team. Appointed ranks are given by Leadership only.
            </Trans>
          </li>
          <li>
            <Trans>
              Appointed ranks need an adult whose identity was checked, and
              every rank needs two-step sign-in.
            </Trans>
          </li>
          <li>
            <Trans>
              No one can give a rank to themselves or above their own. The
              server checks every rule again on each change.
            </Trans>
          </li>
        </Rules>
      </Box>
      <For each={groups()}>
        {(group) => (
          <Box title={title(group.section)}>
            <RankList>
              <For each={group.ranks}>
                {(rank) => (
                  <li data-off={rank.assignable ? undefined : ""}>
                    <button
                      type="button"
                      class="row"
                      data-testid="admin-rank-row"
                      aria-expanded={open() === rank.key}
                      onClick={() =>
                        setOpen(open() === rank.key ? undefined : rank.key)
                      }
                    >
                      <RankPill rank={rank} />
                      <span class="tags">
                        <span>
                          {rank.class === "appointed" ? (
                            <Trans>Appointed</Trans>
                          ) : (
                            <Trans>Open to apply</Trans>
                          )}
                        </span>
                        <Show when={rank.adult}>
                          <span>18+</span>
                        </Show>
                        <Show when={!rank.assignable}>
                          <span>
                            <Trans>Not given now</Trans>
                          </span>
                        </Show>
                      </span>
                      <span class="count">
                        {t`${plural(holders(rank.key), { one: "# person", other: "# people" })}`}
                      </span>
                      <Icon
                        name={open() === rank.key ? "caret-up" : "caret-down"}
                        size={16}
                      />
                    </button>
                    <Show when={open() === rank.key}>
                      <dl class="detail" data-testid="admin-rank-detail">
                        <dt>
                          <Trans>Given by</Trans>
                        </dt>
                        <dd>
                          <Show
                            when={(rank.who_grants ?? []).length}
                            fallback={
                              <Trans>No one: this rank is not given now.</Trans>
                            }
                          >
                            <For each={rank.who_grants}>
                              {(key, i) => (
                                <>
                                  {i() > 0 ? " · " : ""}
                                  {giverName(key)}
                                </>
                              )}
                            </For>
                          </Show>
                        </dd>
                        <dt>
                          <Trans>Sees in the panel</Trans>
                        </dt>
                        <dd class="chips">
                          <Show
                            when={rank.key !== "leadership"}
                            fallback={<Trans>Everything except billing</Trans>}
                          >
                            <For each={sees(rank)}>
                              {(s) => (
                                <span>
                                  <Icon name={s.icon} size={14} />
                                  {sectionName(s.id)}
                                </span>
                              )}
                            </For>
                          </Show>
                        </dd>
                        <Show when={rank.permissions?.length}>
                          <dt>
                            <Trans>Permissions</Trans>
                          </dt>
                          <dd class="codes">
                            <For each={rank.permissions}>
                              {(p) => (
                                <code dir="ltr">
                                  {p.replace(/^platform\./, "")}
                                </code>
                              )}
                            </For>
                          </dd>
                        </Show>
                      </dl>
                    </Show>
                  </li>
                )}
              </For>
            </RankList>
          </Box>
        )}
      </For>
    </>
  );
}

/** Which part of the panel each rank sees, and the panel as one rank sees it */
function Compare(props: { ladder: LadderRank[] }) {
  const { t } = useLingui();
  const rankName = useRankName();
  const title = useSectionTitle();
  const sectionName = useSectionName();
  const [group, setGroup] = createSignal<RankSection>("support");
  const [viewAs, setViewAs] = createSignal<string>("");

  const columns = () =>
    props.ladder
      .filter((rank) => sectionOf(rank) === group())
      .sort((a, b) => a.level - b.level);
  const rows = SECTIONS.filter((s) => !s.ownerOnly);
  const sees = (rank: LadderRank, id: SectionId) =>
    rank.key === "leadership" ||
    visibleSections(rank.permissions ?? [], false).some((s) => s.id === id);

  const asRank = () => props.ladder.find((r) => r.key === viewAs());
  const asSections = () => {
    const rank = asRank();
    if (!rank) return [];
    const list =
      rank.key === "leadership"
        ? SECTIONS.filter((s) => !s.ownerOnly)
        : visibleSections(rank.permissions ?? [], false);
    return GROUP_ORDER.flatMap((g) => list.filter((s) => s.group === g));
  };

  return (
    <>
      <Box
        title={<Trans>Compare ranks</Trans>}
        aside={
          <FloatingSelect
            aria-label={t`Team`}
            data-testid="admin-compare-group"
            value={group()}
            onChange={(e) => setGroup(e.currentTarget.value as RankSection)}
          >
            <For each={SECTION_ORDER}>
              {(s) => <MenuItem value={s}>{title(s)}</MenuItem>}
            </For>
          </FloatingSelect>
        }
      >
        <Matrix>
          <table data-testid="admin-compare">
            <thead>
              <tr>
                <th />
                <th>
                  <Trans>Owner</Trans>
                </th>
                <For each={columns()}>
                  {(rank) => <th>{rankName(rank)}</th>}
                </For>
              </tr>
            </thead>
            <tbody>
              <For each={rows}>
                {(row) => (
                  <tr>
                    <th scope="row">
                      <Icon name={row.icon} size={16} />
                      {sectionName(row.id)}
                    </th>
                    <td data-yes="">
                      <Icon name="check" size={16} />
                    </td>
                    <For each={columns()}>
                      {(rank) => (
                        <td data-yes={sees(rank, row.id) ? "" : undefined}>
                          <Show
                            when={sees(rank, row.id)}
                            fallback={<span aria-label={t`No`}>–</span>}
                          >
                            <Icon name="check" size={16} />
                          </Show>
                        </td>
                      )}
                    </For>
                  </tr>
                )}
              </For>
              <tr class="owner">
                <th scope="row">
                  <Trans>Emails, billing, database, settings</Trans>
                </th>
                <td data-yes="">
                  <Icon name="check" size={16} />
                </td>
                <td colSpan={columns().length}>
                  <Trans>The owner only</Trans>
                </td>
              </tr>
            </tbody>
          </table>
        </Matrix>
      </Box>

      <Box title={<Trans>See the panel as a rank</Trans>}>
        <Muted>
          <Trans>
            Pick a rank to see the menu exactly as a person with only that rank
            sees it.
          </Trans>
        </Muted>
        <FloatingSelect
          data-testid="admin-view-as"
          value={viewAs()}
          onChange={(e) => setViewAs(e.currentTarget.value)}
        >
          <MenuItem value="">{t`Choose a rank`}</MenuItem>
          <For each={SECTION_ORDER}>
            {(s) => (
              <optgroup label={title(s)}>
                <For each={props.ladder.filter((r) => sectionOf(r) === s)}>
                  {(rank) => (
                    <MenuItem value={rank.key}>{rankName(rank)}</MenuItem>
                  )}
                </For>
              </optgroup>
            )}
          </For>
        </FloatingSelect>
        <Show when={asRank()}>
          {(rank) => (
            <ViewAs data-testid="admin-view-as-menu">
              <header>
                <RankPill rank={rank()} />
                <small>
                  <Trans>{asSections().length} parts of the panel</Trans>
                </small>
              </header>
              <ul>
                <For each={asSections()}>
                  {(s) => (
                    <li>
                      <Icon name={s.icon} size={16} />
                      {sectionName(s.id)}
                    </li>
                  )}
                </For>
              </ul>
            </ViewAs>
          )}
        </Show>
      </Box>
    </>
  );
}

/** Who holds which ranks, with their names and pictures */
function Members(
  props: SectionProps & {
    feed: {
      ladder: LadderRank[];
      members: { user: string; ranks: string[]; active: boolean }[];
      owners: string[];
    };
  },
) {
  const rankOf = (key: string) => props.feed.ladder.find((r) => r.key === key);
  const people = () => {
    const owners = props.feed.owners.filter(
      (o) => !props.feed.members.some((m) => m.user === o),
    );
    return [
      ...owners.map((user) => ({ user, ranks: [] as string[], active: true })),
      ...props.feed.members,
    ];
  };
  return (
    <Box title={<Trans>Team members</Trans>}>
      <Show
        when={people().length}
        fallback={
          <Muted>
            <Trans>No one holds a team rank yet.</Trans>
          </Muted>
        }
      >
        <PeopleList>
          <For each={people()}>
            {(member) => (
              <Person
                {...props}
                member={member}
                owner={props.feed.owners.includes(member.user)}
                rankOf={rankOf}
              />
            )}
          </For>
        </PeopleList>
      </Show>
    </Box>
  );
}

function Person(
  props: SectionProps & {
    member: { user: string; ranks: string[]; active: boolean };
    owner: boolean;
    rankOf: (key: string) => LadderRank | undefined;
  },
) {
  const staff = useStaff(props);
  const [user] = useLoad(
    props,
    () => props.member.user,
    (id) => staff.user(id),
  );
  const name = () =>
    user.latest?.display_name ?? user.latest?.username ?? props.member.user;
  return (
    <li data-inactive={props.member.active ? undefined : ""}>
      <button
        type="button"
        data-testid="admin-team-member"
        onClick={() => props.go?.(`users/${props.member.user}`)}
      >
        <Avatar
          src={fileUrl(props, "avatars", user.latest?.avatar)}
          name={name()}
          size={36}
        />
        <span class="who">
          <strong>
            <bdi>{name()}</bdi>
          </strong>
          <Show when={user.latest}>
            {(u) => (
              <small>
                <bdi>
                  @{u().username}#{u().discriminator}
                </bdi>
              </small>
            )}
          </Show>
        </span>
        <span class="ranks">
          <Show when={props.owner}>
            <span class="owner">
              <Icon name="crown" size={14} />
              <Trans>Owner</Trans>
            </span>
          </Show>
          <For each={props.member.ranks}>
            {(key) => (
              <Show when={props.rankOf(key)}>
                {(rank) => <RankPill rank={rank()} />}
              </Show>
            )}
          </For>
          <Show when={!props.member.active}>
            <span class="off">
              <Trans>Access off</Trans>
            </span>
          </Show>
        </span>
      </button>
    </li>
  );
}

/** Give or take a rank, and the identity check */
function Change(
  props: SectionProps & {
    ladder: LadderRank[];
    leads: boolean;
    onChanged: () => void;
  },
) {
  const { t } = useLingui();
  const rankName = useRankName();
  const title = useSectionTitle();
  const actions = useActions(props);
  const [person, setPerson] = createSignal<UserRow>();
  const [rankKey, setRankKey] = createSignal("");
  const [give, setGive] = createSignal(true);
  const [idPerson, setIdPerson] = createSignal<UserRow>();
  const [idChecked, setIdChecked] = createSignal(true);
  const rank = () => props.ladder.find((r) => r.key === rankKey());
  const label = (u: UserRow) =>
    `${u.display_name ?? u.username} (@${u.username})`;

  function changeRank() {
    const p = person();
    const r = rank();
    if (!p || !r) return;
    actions.ask({
      title: give() ? t`Give a rank` : t`Take a rank`,
      summary: give()
        ? t`Give the rank ${rankName(r)} to ${label(p)}`
        : t`Take the rank ${rankName(r)} from ${label(p)}`,
      reason: true,
      run: (reason) => props.api.setRank(p.id, r.key, give(), reason),
      done: () => {
        setPerson(undefined);
        setRankKey("");
        props.onChanged();
      },
    });
  }

  function identity() {
    const p = idPerson();
    if (!p) return;
    actions.ask({
      title: t`Identity check`,
      summary: idChecked()
        ? t`Mark ${label(p)} as a checked adult`
        : t`Remove the identity check of ${label(p)}`,
      reason: true,
      run: (reason) => props.api.identityCheck(p.id, idChecked(), reason),
      done: () => setIdPerson(undefined),
    });
  }

  return (
    <>
      <actions.Done />
      <Box title={<Trans>Give or take a rank</Trans>}>
        <Field>
          <span>
            <Trans>Person</Trans>
          </span>
          <PersonPicker
            api={props.api}
            onEnded={props.onEnded}
            picked={person()}
            onPick={setPerson}
            testid="admin-rank-person"
          />
        </Field>
        <Field>
          <span>
            <Trans>Rank</Trans>
          </span>
          <FloatingSelect
            data-testid="admin-rank-key"
            value={rankKey()}
            onChange={(e) => setRankKey(e.currentTarget.value)}
          >
            <MenuItem value="">{t`Choose a rank`}</MenuItem>
            <For each={SECTION_ORDER}>
              {(s) => (
                <Show when={props.ladder.some((r) => sectionOf(r) === s)}>
                  <optgroup label={title(s)}>
                    <For each={props.ladder.filter((r) => sectionOf(r) === s)}>
                      {(r) => <MenuItem value={r.key}>{rankName(r)}</MenuItem>}
                    </For>
                  </optgroup>
                </Show>
              )}
            </For>
          </FloatingSelect>
        </Field>
        <Show when={rank()?.class === "appointed" && give()}>
          <Muted>
            <Trans>
              This rank is appointed: the person must be an adult whose identity
              was checked.
            </Trans>
          </Muted>
        </Show>
        <Choice role="radiogroup">
          <label>
            <input
              type="radio"
              checked={give()}
              onChange={() => setGive(true)}
            />
            <Trans>Give</Trans>
          </label>
          <label>
            <input
              type="radio"
              checked={!give()}
              onChange={() => setGive(false)}
            />
            <Trans>Take</Trans>
          </label>
        </Choice>
        <Buttons>
          <ActionButton
            primary
            testid="admin-rank-go"
            disabled={!person() || !rank() || actions.busy()}
            onClick={changeRank}
          >
            <Trans>Continue</Trans>
          </ActionButton>
        </Buttons>
      </Box>

      <Show when={props.leads}>
        <Box title={<Trans>Identity check</Trans>}>
          <Muted>
            <Trans>
              Mark a team member as checked once you have seen they are a real
              adult. Appointed ranks need it. You can't check yourself.
            </Trans>
          </Muted>
          <Field>
            <span>
              <Trans>Person</Trans>
            </span>
            <PersonPicker
              api={props.api}
              onEnded={props.onEnded}
              picked={idPerson()}
              onPick={setIdPerson}
              testid="admin-identity-person"
            />
          </Field>
          <Choice role="radiogroup">
            <label>
              <input
                type="radio"
                checked={idChecked()}
                onChange={() => setIdChecked(true)}
              />
              <Trans>Checked</Trans>
            </label>
            <label>
              <input
                type="radio"
                checked={!idChecked()}
                onChange={() => setIdChecked(false)}
              />
              <Trans>Remove the check</Trans>
            </label>
          </Choice>
          <Buttons>
            <ActionButton
              primary
              testid="admin-identity-go"
              disabled={!idPerson() || actions.busy()}
              onClick={identity}
            >
              <Trans>Continue</Trans>
            </ActionButton>
          </Buttons>
        </Box>
      </Show>
      <actions.Dialog />
    </>
  );
}

const Rules = styled("ul", {
  base: {
    margin: 0,
    paddingInlineStart: "20px",
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    color: "var(--z-fg-secondary)",
    fontSize: "14px",
    lineHeight: 1.55,
  },
});

const RankList = styled("ul", {
  base: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
    "& > li": { borderTop: "1px solid var(--z-border-subtle)" },
    "& > li:first-child": { borderTop: "none" },
    "& > li[data-off]": { opacity: 0.6 },
    "& .row": {
      width: "100%",
      display: "flex",
      alignItems: "center",
      gap: "12px",
      padding: "10px 4px",
      border: "none",
      background: "transparent",
      color: "var(--z-fg-primary)",
      font: "inherit",
      textAlign: "start",
      cursor: "pointer",
      "--z-icon-color": "var(--z-fg-muted)",
      _hover: { background: "var(--z-hover)" },
      borderRadius: "8px",
    },
    "& .tags": {
      flex: 1,
      display: "flex",
      flexWrap: "wrap",
      gap: "6px",
      "& span": {
        fontSize: "12px",
        color: "var(--z-fg-muted)",
        padding: "2px 8px",
        borderRadius: "999px",
        border: "1px solid var(--z-border-subtle)",
      },
    },
    "& .count": {
      fontSize: "13px",
      color: "var(--z-fg-muted)",
      whiteSpace: "nowrap",
    },
    "& .detail": {
      display: "grid",
      gridTemplateColumns: "max-content 1fr",
      gap: "8px 16px",
      margin: "0 4px 12px",
      padding: "12px 14px",
      borderRadius: "10px",
      background: "var(--z-bg-raised)",
      fontSize: "13px",
      "& dt": { color: "var(--z-fg-muted)" },
      "& dd": { margin: 0 },
      "& .chips, & .codes": { display: "flex", flexWrap: "wrap", gap: "6px" },
      "& .chips span": {
        display: "inline-flex",
        alignItems: "center",
        gap: "5px",
        "--z-icon-color": "var(--z-fg-muted)",
      },
      "& .chips span + span::before": {
        content: '"·"',
        color: "var(--z-fg-muted)",
        marginInlineEnd: "6px",
      },
      "& code": {
        fontSize: "12px",
        padding: "1px 6px",
        borderRadius: "6px",
        background: "var(--z-card-bg)",
        color: "var(--z-fg-secondary)",
      },
    },
  },
});

const Matrix = styled("div", {
  base: {
    overflowX: "auto",
    "& table": { width: "100%", borderCollapse: "collapse", fontSize: "13px" },
    "& th, & td": {
      padding: "8px 10px",
      borderBottom: "1px solid var(--z-border-subtle)",
      textAlign: "center",
      whiteSpace: "nowrap",
    },
    "& thead th": {
      color: "var(--z-fg-muted)",
      fontWeight: 600,
      fontSize: "12px",
    },
    "& tbody th": {
      textAlign: "start",
      fontWeight: 500,
      "--z-icon-color": "var(--z-fg-muted)",
      "& .z-icon": {
        display: "inline-flex",
        marginInlineEnd: "8px",
        verticalAlign: "-3px",
      },
    },
    "& td": { color: "var(--z-fg-muted)" },
    "& td[data-yes]": { "--z-icon-color": "var(--z-status-success)" },
    "& td .z-icon": { display: "inline-flex" },
    "& tr.owner td:last-child": {
      color: "var(--z-fg-secondary)",
      textAlign: "start",
    },
  },
});

const ViewAs = styled("div", {
  base: {
    marginTop: "12px",
    padding: "12px",
    borderRadius: "12px",
    background: "var(--z-bg-raised)",
    maxWidth: "320px",
    "& header": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      marginBottom: "8px",
    },
    "& small": { color: "var(--z-fg-muted)" },
    "& ul": {
      listStyle: "none",
      margin: 0,
      padding: 0,
      display: "flex",
      flexDirection: "column",
      gap: "2px",
    },
    "& li": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      padding: "7px 10px",
      borderRadius: "8px",
      fontSize: "14px",
      color: "var(--z-fg-secondary)",
      "--z-icon-color": "var(--z-fg-muted)",
    },
  },
});

const PeopleList = styled("ul", {
  base: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
    "& li + li": { borderTop: "1px solid var(--z-border-subtle)" },
    "& li[data-inactive]": { opacity: 0.6 },
    "& button": {
      width: "100%",
      display: "flex",
      alignItems: "center",
      gap: "12px",
      padding: "10px 6px",
      border: "none",
      borderRadius: "8px",
      background: "transparent",
      color: "var(--z-fg-primary)",
      font: "inherit",
      textAlign: "start",
      cursor: "pointer",
      _hover: { background: "var(--z-hover)" },
    },
    "& .who": {
      display: "flex",
      flexDirection: "column",
      minWidth: 0,
      flex: 1,
    },
    "& .who small": { color: "var(--z-fg-muted)", fontSize: "12px" },
    "& .ranks": {
      display: "flex",
      flexWrap: "wrap",
      gap: "6px",
      justifyContent: "flex-end",
    },
    "& .owner": {
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      fontSize: "12px",
      fontWeight: 700,
      color: "#E8B931",
      "--z-icon-color": "#E8B931",
    },
    "& .off": { fontSize: "12px", color: "var(--z-status-warning)" },
  },
});

const Choice = styled("div", {
  base: {
    display: "flex",
    gap: "16px",
    margin: "4px 0 8px",
    "& label": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      cursor: "pointer",
    },
  },
});
