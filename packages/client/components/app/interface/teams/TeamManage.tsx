import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
} from "solid-js";

import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/solid/macro";
import type { User } from "@zrzur/sdk/solid";

import { useClient } from "@revolt/client";
import {
  type Team,
  type TeamLimits,
  type TeamMember,
  type TeamRequest,
  type TeamRole,
  TEAM_LIMITS,
  TOP_TEAM_LIMITS,
  canRecruit,
  canRemove,
  sortMembers,
  teamApi,
  unlockLevel,
} from "@revolt/client/teams";
import { teamGone } from "@revolt/client/teamTags";
import { hasSearchText } from "@revolt/common/lib/arabicFold";
import { useNavigate } from "@revolt/routing";
import {
  Avatar,
  Button,
  FloatingSelect,
  MenuItem,
  TextField,
} from "@revolt/ui";

import { useTeamLabels } from "./labels";
import {
  Actions,
  Box,
  BoxHead,
  Chip,
  ConfirmButton,
  Empty,
  LevelLock,
  Note,
  PeopleList,
  PersonRow,
  TeamProblem,
} from "./parts";
import {
  inviteCandidates,
  nameOf,
  personOf,
  searchServerMembers,
} from "./people";

/**
 * Running a team (proposal 0008, Roles): the roster with its roles,
 * invites, applications and, for the captain, handing over and disbanding.
 * Co-captains invite, accept applications and remove members; the captain
 * does everything. The server checks each step again.
 */
export function TeamManage(props: {
  team: Team;
  members: TeamMember[];
  myRole: TeamRole;
  limits: TeamLimits;
  onChanged: () => Promise<void> | void;
}) {
  const { t } = useLingui();
  const client = useClient();
  /**
   * The captain of a server's team is its owner: only the home server's
   * owner can take over (a team whose home is gone has no such rule)
   */
  const canLead = (user: string) =>
    !props.team.home ||
    (!!props.team.server &&
      client().servers.get(props.team.server)?.ownerId === user);
  const navigate = useNavigate();
  const labels = useTeamLabels();
  const api = () => teamApi(client());
  const me = () => client().user?.id ?? "";
  const captain = () => props.myRole === "Captain";
  // below the larger roster's level: the lock and the way to give Wings
  const hint = () => props.limits.members < TOP_TEAM_LIMITS.members;

  const [requests, setRequests] = createSignal<TeamRequest[]>([]);
  const [error, setError] = createSignal<unknown>();
  const [busy, setBusy] = createSignal<string>();

  async function loadRequests() {
    try {
      setRequests(await api().requests(props.team._id, "Pending"));
    } catch (err) {
      setError(err);
    }
  }
  createEffect(
    on(
      () => [props.team._id, props.members.length],
      () => void loadRequests(),
    ),
  );

  const run = async (key: string, action: () => Promise<unknown>) => {
    setBusy(key);
    setError(undefined);
    try {
      await action();
      await props.onChanged();
      await loadRequests();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(undefined);
    }
  };

  const applications = () =>
    requests().filter((request) => request.kind === "Application");
  const invites = () =>
    requests().filter((request) => request.kind === "Invite");
  const coCaptains = () =>
    props.members.filter((member) => member.role === "CoCaptain").length;
  const full = () => props.members.length >= props.limits.members;

  return (
    <>
      <Show when={error()}>
        <TeamProblem error={error()} />
      </Show>

      <Box data-testid="team-manage-members">
        <BoxHead>
          <h2>
            <Trans>Members</Trans>
          </h2>
          <Chip data-testid="team-manage-count">
            <Trans>
              {labels.number(props.members.length)} of{" "}
              {labels.number(props.limits.members)}
            </Trans>
          </Chip>
        </BoxHead>
        <Show when={hint()}>
          <Note>
            <Trans>
              Co-captains: {labels.number(coCaptains())} of{" "}
              {labels.number(props.limits.cocaptains)}.
            </Trans>{" "}
            {t`Up to ${plural(TOP_TEAM_LIMITS.members, {
              one: "# member",
              other: "# members",
            })} and ${plural(TOP_TEAM_LIMITS.cocaptains, {
              one: "# co-captain",
              other: "# co-captains",
            })} from a higher level.`}{" "}
            <LevelLock
              level={unlockLevel("members")}
              team={props.team}
              onChanged={() => void props.onChanged()}
            />
          </Note>
        </Show>
        <PeopleList>
          <For each={sortMembers(props.members)}>
            {(member) => {
              const user = () => personOf(client(), member._id.user);
              const self = () => member._id.user === me();
              return (
                <PersonRow data-manage-member={member._id.user}>
                  <Avatar
                    size={32}
                    src={user()?.avatarURL}
                    fallback={nameOf(user())}
                  />
                  <div data-who>
                    <span data-name>
                      <bdi>{nameOf(user())}</bdi>
                    </span>
                    <span data-sub>{labels.role(member.role)}</span>
                  </div>
                  <Actions>
                    <Show when={captain() && !self()}>
                      <FloatingSelect
                        aria-label={t`Role of ${nameOf(user())}`}
                        value={member.role}
                        disabled={!!busy()}
                        onChange={(event) => {
                          const role = event.currentTarget.value as TeamRole;
                          if (role === member.role) return;
                          void run(`role-${member._id.user}`, () =>
                            api().setRole(
                              props.team._id,
                              member._id.user,
                              role,
                            ),
                          );
                        }}
                      >
                        <MenuItem value="CoCaptain">
                          {labels.role("CoCaptain")}
                        </MenuItem>
                        <MenuItem value="Member">
                          {labels.role("Member")}
                        </MenuItem>
                      </FloatingSelect>
                      <Show when={canLead(member._id.user)}>
                        <ConfirmButton
                          testId="team-hand-over"
                          disabled={!!busy()}
                          confirm={t`Press again: ${nameOf(user())} becomes captain`}
                          onConfirm={() =>
                            run(`captain-${member._id.user}`, () =>
                              api().handOver(props.team._id, member._id.user),
                            )
                          }
                        >
                          <Trans>Make captain</Trans>
                        </ConfirmButton>
                      </Show>
                    </Show>
                    <Show
                      when={!self() && canRemove(props.myRole, member.role)}
                    >
                      <ConfirmButton
                        danger
                        testId="team-remove-member"
                        disabled={!!busy()}
                        onConfirm={() =>
                          run(`remove-${member._id.user}`, () =>
                            api().remove(props.team._id, member._id.user),
                          )
                        }
                      >
                        <Trans>Remove</Trans>
                      </ConfirmButton>
                    </Show>
                  </Actions>
                </PersonRow>
              );
            }}
          </For>
        </PeopleList>
      </Box>

      <Show when={canRecruit(props.myRole)}>
        <InviteBox
          team={props.team}
          members={props.members}
          invited={invites().map((request) => request.user)}
          full={full()}
          hint={hint()}
          onInvite={(user) =>
            run(`invite-${user}`, () => api().invite(props.team._id, user))
          }
          busy={!!busy()}
        />

        <Box data-testid="team-applications">
          <h2>
            <Trans>Applications</Trans>
          </h2>
          <Show
            when={applications().length}
            fallback={
              <Empty testId="team-applications-empty">
                <Trans>No applications are waiting.</Trans>
              </Empty>
            }
          >
            <PeopleList>
              <For each={applications()}>
                {(request) => (
                  <ApplicationRow
                    team={props.team}
                    request={request}
                    busy={!!busy()}
                    full={full()}
                    onAccept={() =>
                      run(`accept-${request._id}`, () =>
                        api().acceptRequest(props.team._id, request._id),
                      )
                    }
                    onRefuse={(reason) =>
                      run(`refuse-${request._id}`, () =>
                        api().refuseRequest(
                          props.team._id,
                          request._id,
                          reason,
                        ),
                      )
                    }
                  />
                )}
              </For>
            </PeopleList>
          </Show>
        </Box>

        <Show when={invites().length}>
          <Box data-testid="team-sent-invites">
            <h2>
              <Trans>Invites sent</Trans>
            </h2>
            <PeopleList>
              <For each={invites()}>
                {(request) => {
                  const user = () => personOf(client(), request.user);
                  return (
                    <PersonRow>
                      <Avatar
                        size={32}
                        src={user()?.avatarURL}
                        fallback={nameOf(user())}
                      />
                      <div data-who>
                        <span data-name>
                          <bdi>{nameOf(user())}</bdi>
                        </span>
                        <span data-sub>
                          {labels.requestStatus(request.status)}
                        </span>
                      </div>
                    </PersonRow>
                  );
                }}
              </For>
            </PeopleList>
          </Box>
        </Show>
      </Show>

      <Show when={captain()}>
        <Disband
          team={props.team}
          onDisbanded={() => {
            // away from the page first, then every list forgets the team
            navigate("/teams", { replace: true });
            teamGone(props.team._id);
          }}
          onError={setError}
        />
      </Show>
    </>
  );
}

/**
 * Find a person to invite: friends first, then everyone the app knows, then
 * the members of your servers as the server's member search finds them (a
 * server's members are not in the app until its member list was opened)
 */
function InviteBox(props: {
  team: Team;
  members: TeamMember[];
  invited: string[];
  full: boolean;
  hint: boolean;
  busy: boolean;
  onInvite: (user: string) => void;
}) {
  const { t } = useLingui();
  const client = useClient();
  const [query, setQuery] = createSignal("");
  const [found, setFound] = createSignal<User[]>([]);
  const [searching, setSearching] = createSignal(false);

  // one round of server searches after the typing rests; the last one counts
  let timer: ReturnType<typeof setTimeout> | undefined;
  let asked = 0;
  onCleanup(() => clearTimeout(timer));
  const search = (text: string) => {
    setQuery(text);
    clearTimeout(timer);
    const name = text.trim();
    const mine = ++asked;
    setFound([]);
    if (!hasSearchText(name)) {
      setSearching(false);
      return;
    }
    setSearching(true);
    timer = setTimeout(async () => {
      const users = await searchServerMembers(client(), name);
      if (mine !== asked) return;
      setFound(users);
      setSearching(false);
    }, 250);
  };

  const candidates = createMemo(() => {
    const text = query().trim();
    if (!hasSearchText(text)) return [] as User[];
    const taken = new Set([
      ...props.members.map((member) => member._id.user),
      ...props.invited,
      client().user?.id,
    ]);
    return inviteCandidates(client().users.toList(), text, taken, found());
  });

  return (
    <Box data-testid="team-invite">
      <h2>
        <Trans>Invite players</Trans>
      </h2>
      <Show
        when={!props.full}
        fallback={
          <Note data-testid="team-full">
            <Trans>The team is full.</Trans>{" "}
            <Show when={props.hint}>
              <LevelLock level={unlockLevel("members")} team={props.team} />
            </Show>
          </Note>
        }
      >
        <TextField
          label={t`Name`}
          value={query()}
          placeholder={t`Search your friends and people you know`}
          onInput={(event) => search(event.currentTarget.value)}
          data-testid="team-invite-search"
        />
        <Show
          when={candidates().length}
          fallback={
            <Show when={query().trim() && !searching()}>
              <Note data-testid="team-invite-none">
                <Trans>
                  No one found. Only people you share a server or a chat with
                  can be found here.
                </Trans>
              </Note>
            </Show>
          }
        >
          <PeopleList>
            <For each={candidates()}>
              {(user) => (
                <PersonRow data-invite-candidate={user.id}>
                  <Avatar
                    size={32}
                    src={user.avatarURL}
                    fallback={nameOf(user)}
                  />
                  <div data-who>
                    <span data-name>
                      <bdi>{nameOf(user)}</bdi>
                    </span>
                    <span data-sub>
                      <bdi>{user.username}</bdi>
                    </span>
                  </div>
                  <Button
                    size="sm"
                    variant="tonal"
                    isDisabled={props.busy}
                    onPress={() => {
                      props.onInvite(user.id);
                      search("");
                    }}
                  >
                    <Trans>Invite</Trans>
                  </Button>
                </PersonRow>
              )}
            </For>
          </PeopleList>
        </Show>
      </Show>
    </Box>
  );
}

/** One application: who, their message and answers, and the decision */
function ApplicationRow(props: {
  team: Team;
  request: TeamRequest;
  busy: boolean;
  full: boolean;
  onAccept: () => void;
  onRefuse: (reason?: string) => void;
}) {
  const { t } = useLingui();
  const question = (index: number) =>
    props.team.recruiting.questions[index] ?? t`Answer`;
  const client = useClient();
  const [refusing, setRefusing] = createSignal(false);
  const [reason, setReason] = createSignal("");
  const user = () => personOf(client(), props.request.user);

  return (
    <PersonRow data-application={props.request._id}>
      <Avatar size={32} src={user()?.avatarURL} fallback={nameOf(user())} />
      <div data-who>
        <span data-name>
          <bdi>{nameOf(user())}</bdi>
        </span>
        <Show when={props.request.message}>
          <span data-sub dir="auto">
            {props.request.message}
          </span>
        </Show>
        <For each={props.request.answers ?? []}>
          {(answer, index) => (
            <span data-sub dir="auto">
              <bdi>{question(index())}</bdi>
              {/* a question already ends in its mark: "؟ …", never "؟: …" */}
              {/[?؟:：]\s*$/.test(question(index())) ? " " : ": "}
              <bdi>{answer}</bdi>
            </span>
          )}
        </For>
        <Show when={refusing()}>
          <TextField
            label={t`Reason (optional)`}
            value={reason()}
            maxlength={TEAM_LIMITS.reason}
            onInput={(event) => setReason(event.currentTarget.value)}
            data-testid="team-refuse-reason"
          />
        </Show>
      </div>
      <Actions>
        <Show
          when={refusing()}
          fallback={
            <>
              <Button
                size="sm"
                variant="filled"
                isDisabled={props.busy || props.full}
                data-testid="team-accept-application"
                onPress={props.onAccept}
              >
                <Trans>Accept</Trans>
              </Button>
              <Button
                size="sm"
                variant="tonal"
                isDisabled={props.busy}
                data-testid="team-refuse-application"
                onPress={() => setRefusing(true)}
              >
                <Trans>Refuse</Trans>
              </Button>
            </>
          }
        >
          <Button
            size="sm"
            variant="_error"
            isDisabled={props.busy}
            data-testid="team-refuse-confirm"
            onPress={() => props.onRefuse(reason().trim() || undefined)}
          >
            <Trans>Refuse</Trans>
          </Button>
          <Button size="sm" variant="text" onPress={() => setRefusing(false)}>
            <Trans>Cancel</Trans>
          </Button>
        </Show>
      </Actions>
    </PersonRow>
  );
}

/** Disband: the captain types the team's name to confirm */
function Disband(props: {
  team: Team;
  onDisbanded: () => void;
  onError: (error: unknown) => void;
}) {
  const { t } = useLingui();
  const client = useClient();
  const [name, setName] = createSignal("");
  const [busy, setBusy] = createSignal(false);
  const matches = () => name().trim() === props.team.name;

  return (
    <Box data-testid="team-disband">
      <h2>
        <Trans>Disband the team</Trans>
      </h2>
      <Note>
        <Trans>
          The team, its tag and its record are gone for everyone. This can't be
          undone.
        </Trans>
      </Note>
      <TextField
        label={t`Type the team's name to confirm`}
        value={name()}
        onInput={(event) => setName(event.currentTarget.value)}
        data-testid="team-disband-name"
      />
      <Actions>
        <Button
          size="sm"
          variant="_error"
          isDisabled={!matches() || busy()}
          data-testid="team-disband-confirm"
          onPress={async () => {
            setBusy(true);
            try {
              await teamApi(client()).disband(props.team._id, name().trim());
              props.onDisbanded();
            } catch (err) {
              props.onError(err);
            } finally {
              setBusy(false);
            }
          }}
        >
          <Trans>Disband</Trans>
        </Button>
      </Actions>
    </Box>
  );
}
