import { For, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";

import type { TeamCrest } from "@revolt/client/teams";
import { TeamAvatar } from "@revolt/ui/components/features/profiles/TeamAvatar";

import {
  type SectionProps,
  ActionButton,
  Buttons,
  Loaded,
  Muted,
  Rows,
  Search,
  Stack,
  Status,
  can,
  fileUrl,
  num,
  useActions,
  useLoad,
  useStaff,
} from "./kit";
import { Ago, Box, Columns, CopyId, Facts, Page } from "./page";
import { Field } from "./parts";
import { EntityLink } from "./serverMore";
import type { StaffTeam, TeamRole } from "./staffApi";

/** A team's logo, or its drawn crest, or its letters */
function Crest(props: SectionProps & { team: StaffTeam; size: number }) {
  return (
    <TeamAvatar
      team={{
        _id: props.team._id,
        name: props.team.name,
        tag_colour: props.team.tag_colour,
        crest: (props.team.crest ?? null) as TeamCrest | null,
      }}
      url={fileUrl(props, "icons", props.team.logo?._id)}
      size={props.size}
    />
  );
}

/**
 * Player teams: find a team, read who is in it, and (with
 * `platform.servers.restrict`) rename it, take its logo away or disband
 * it. Every change goes through the confirm step.
 */
export function TeamsSection(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const actions = useActions(props);
  const restrict = () => can(props, "platform.servers.restrict");

  const [search, setSearch] = createSignal("");
  // pages: the ids each page starts after
  const [pages, setPages] = createSignal<string[]>([]);
  const [list, reload] = useLoad(
    props,
    () => ({ q: search(), after: pages()[pages().length - 1] }),
    (s) => staff.teams(s.q || undefined, s.after),
  );
  // the open team is in the address: /admin/teams/<id>
  const openId = () => props.path?.[0];
  const open = (id?: string) => props.go?.(id ? `teams/${id}` : "teams");
  const [detail, reloadDetail] = useLoad(props, openId, (id) => staff.team(id));

  const [name, setName] = createSignal("");
  const [tag, setTag] = createSignal("");

  const roleName = (role: TeamRole) =>
    role === "Captain"
      ? t`Captain`
      : role === "CoCaptain"
        ? t`Co-captain`
        : t`Member`;

  function rename(team: StaffTeam) {
    setName(team.name);
    setTag(team.tag);
    actions.ask({
      title: t`Rename the team`,
      summary: t`${team.name} [${team.tag}]: a new name or tag. The members are told.`,
      fields: () => (
        <>
          <Field>
            <span>
              <Trans>Name</Trans>
            </span>
            <input
              dir="auto"
              maxLength={100}
              data-testid="admin-team-name"
              value={name()}
              onInput={(e) => setName(e.currentTarget.value)}
            />
          </Field>
          <Field>
            <span>
              <Trans>Tag</Trans>
            </span>
            <input
              dir="auto"
              maxLength={16}
              data-testid="admin-team-tag"
              value={tag()}
              onInput={(e) => setTag(e.currentTarget.value)}
            />
          </Field>
        </>
      ),
      fieldsReady: () =>
        name().trim().length >= 1 &&
        tag().trim().length >= 1 &&
        (name().trim() !== team.name || tag().trim() !== team.tag),
      reason: true,
      run: (reason) =>
        staff.teamAction(team._id, "rename", reason, {
          name: name().trim(),
          // the tag only when it changes: the server checks it again
          ...(tag().trim() !== team.tag ? { tag: tag().trim() } : {}),
        }),
      done: () => {
        reload();
        reloadDetail();
      },
    });
  }

  function clearLogo(team: StaffTeam) {
    actions.ask({
      title: t`Remove the team's logo`,
      summary: t`${team.name}: the logo is taken away. The team shows its crest or letters instead.`,
      reason: true,
      run: (reason) => staff.teamAction(team._id, "clear_logo", reason),
      done: () => {
        reload();
        reloadDetail();
      },
    });
  }

  function disband(team: StaffTeam) {
    actions.ask({
      title: t`Disband the team`,
      summary: t`${team.name} [${team.tag}] ends for good: its ${num(team.member_count)} members leave it and its tag goes away. This cannot be undone.`,
      reason: true,
      run: (reason) => staff.teamAction(team._id, "disband", reason),
      done: () => {
        open(undefined);
        reload();
      },
    });
  }

  return (
    <Stack data-testid="admin-teams">
      <actions.Done />
      <Show when={!openId()}>
        <Search
          placeholder={t`Team name, tag or id`}
          initial={search()}
          onSearch={(text) => {
            setPages([]);
            setSearch(text);
          }}
        />
        <Loaded data={list}>
          {(page) => (
            <Show
              when={page.teams.length}
              fallback={
                <Muted>
                  <Trans>No team found.</Trans>
                </Muted>
              }
            >
              <Rows>
                <For each={page.teams}>
                  {(team) => (
                    <li>
                      <button
                        type="button"
                        data-testid="admin-team-row"
                        onClick={() => open(team._id)}
                      >
                        <Crest {...props} team={team} size={32} />
                        <span class="grow">
                          <strong>
                            <bdi>{team.name}</bdi>
                          </strong>{" "}
                          <small>
                            <bdi>[{team.tag}]</bdi>
                          </small>
                          <br />
                          <small>
                            <Trans>{num(team.member_count)} members</Trans>
                          </small>
                        </span>
                        <Show when={team.featured}>
                          <Status tone="info">
                            <Trans>Featured</Trans>
                          </Status>
                        </Show>
                      </button>
                    </li>
                  )}
                </For>
              </Rows>
              <Buttons>
                <Show when={pages().length}>
                  <ActionButton onClick={() => setPages([])}>
                    <Trans>First page</Trans>
                  </ActionButton>
                </Show>
                <Show when={page.next}>
                  {(next) => (
                    <ActionButton
                      testid="admin-teams-next"
                      onClick={() => setPages([...pages(), next()])}
                    >
                      <Trans>Next page</Trans>
                    </ActionButton>
                  )}
                </Show>
              </Buttons>
            </Show>
          )}
        </Loaded>
      </Show>
      <Show when={openId()}>
        <Loaded data={detail}>
          {(d) => (
            <Page
              testid="admin-team"
              back={{ label: t`Player teams`, onClick: () => open(undefined) }}
              picture={<Crest {...props} team={d.team} size={56} />}
              title={<bdi>{d.team.name}</bdi>}
              subtitle={
                <>
                  <bdi>[{d.team.tag}]</bdi>
                  <CopyId id={d.team._id} />
                </>
              }
            >
              <Columns>
                <div>
                  <Box title={t`Members`} aside={num(d.members.length)}>
                    <Rows>
                      <For each={d.members}>
                        {(member) => (
                          <li>
                            <div>
                              <span class="grow">
                                <EntityLink
                                  to={`users/${member.user}`}
                                  go={props.go}
                                >
                                  {member.user}
                                </EntityLink>
                                <br />
                                <small>
                                  <Trans>
                                    Joined <Ago ms={member.joined_at} />
                                  </Trans>
                                </small>
                              </span>
                              <Status
                                tone={
                                  member.role === "Member" ? "neutral" : "info"
                                }
                              >
                                {roleName(member.role)}
                              </Status>
                            </div>
                          </li>
                        )}
                      </For>
                    </Rows>
                  </Box>
                  <Show when={d.team.description}>
                    <Box title={t`About`}>
                      <p
                        dir="auto"
                        style={{
                          "white-space": "pre-wrap",
                          "unicode-bidi": "plaintext",
                        }}
                      >
                        {d.team.description}
                      </p>
                    </Box>
                  </Show>
                </div>
                <div>
                  <Box title={t`The team`}>
                    <Facts
                      rows={[
                        [
                          t`Captain`,
                          <EntityLink
                            to={`users/${d.team.captain}`}
                            go={props.go}
                          >
                            {d.team.captain}
                          </EntityLink>,
                        ],
                        [
                          t`Home server`,
                          d.team.home ? (
                            <EntityLink
                              to={`servers/${d.team.home._id}`}
                              go={props.go}
                            >
                              {d.team.home.name}
                            </EntityLink>
                          ) : (
                            d.team.server
                          ),
                        ],
                        [t`Members`, num(d.team.member_count)],
                        [t`Region`, d.team.region],
                        [
                          t`Tournaments won`,
                          d.team.record
                            ? `${num(d.team.record.wins)} / ${num(d.team.record.tournaments)}`
                            : undefined,
                        ],
                        [
                          t`Matches won and lost`,
                          d.team.record
                            ? `${num(d.team.record.matches_won)} / ${num(d.team.record.matches_lost)}`
                            : undefined,
                        ],
                        [t`Created`, <Ago ms={d.team.created_at} />],
                        [t`Changed`, <Ago ms={d.team.updated_at} />],
                      ]}
                    />
                  </Box>
                  <Show when={restrict()}>
                    <Box
                      title={t`Change the team`}
                      tone="warn"
                      testid="admin-team-actions"
                    >
                      <Muted>
                        <Trans>
                          For a name, tag or logo that breaks the rules. Every
                          change needs a reason and a new code, and goes to the
                          audit log.
                        </Trans>
                      </Muted>
                      <Buttons>
                        <ActionButton
                          testid="admin-team-rename"
                          onClick={() => rename(d.team)}
                        >
                          <Trans>Rename</Trans>
                        </ActionButton>
                        <Show when={d.team.logo}>
                          <ActionButton
                            testid="admin-team-clear-logo"
                            danger
                            onClick={() => clearLogo(d.team)}
                          >
                            <Trans>Remove the logo</Trans>
                          </ActionButton>
                        </Show>
                        <ActionButton
                          testid="admin-team-disband"
                          danger
                          onClick={() => disband(d.team)}
                        >
                          <Trans>Disband</Trans>
                        </ActionButton>
                      </Buttons>
                    </Box>
                  </Show>
                </div>
              </Columns>
            </Page>
          )}
        </Loaded>
      </Show>
      <actions.Dialog />
    </Stack>
  );
}
