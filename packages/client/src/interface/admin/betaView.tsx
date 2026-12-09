import { For, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";

import {
  type SectionProps,
  ActionButton,
  Buttons,
  Loaded,
  Muted,
  Rows,
  Stack,
  Status,
  Tabs,
  can,
  num,
  useActions,
  useLoad,
  useStaff,
} from "./kit";
import { toneOf } from "./labels";
import { Ago, Box } from "./page";
import { Field } from "./parts";
import { EntityLink } from "./serverMore";
import { PersonPicker } from "./serverParts";
import type {
  BetaFeature,
  BetaMember,
  BetaMemberAction,
  BetaStatus,
  UserRow,
} from "./staffApi";

/** A feature id: lowercase letters, digits, `-` and `_` (2 to 48) */
const FEATURE_ID = /^[a-z0-9_-]{2,48}$/;

/**
 * The beta program: which features are switched on and for whom, and
 * who tests them. `platform.settings.read` reads it; changing anything
 * needs `platform.settings.manage` and a fresh code.
 */
export function BetaSection(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const actions = useActions(props);
  const manage = () => can(props, "platform.settings.manage") || !!props.owner;

  const [features, reloadFeatures] = useLoad(
    props,
    () => true,
    () => staff.betaFeatures(),
  );
  const [status, setStatus] = createSignal<BetaStatus | "all">("Requested");
  const [members, reloadMembers] = useLoad(
    props,
    () => ({ status: status() }),
    (s) => staff.betaMembers(s.status === "all" ? undefined : s.status),
  );

  // the feature being written in the confirm step
  const [fid, setFid] = createSignal("");
  const [fname, setFname] = createSignal("");
  const [fabout, setFabout] = createSignal("");
  const [fon, setFon] = createSignal(false);
  const [fall, setFall] = createSignal(false);

  function editFeature(feature?: BetaFeature) {
    setFid(feature?._id ?? "");
    setFname(feature?.name ?? "");
    setFabout(feature?.description ?? "");
    setFon(feature?.enabled ?? false);
    setFall(feature?.all_testers ?? false);
    actions.ask({
      title: feature ? t`Change the beta feature` : t`Add a beta feature`,
      summary: feature
        ? t`${feature.name}: its name, its text and who gets it`
        : t`A new feature testers can be given`,
      fields: () => (
        <>
          <Field>
            <span>
              <Trans>Id (lowercase letters, digits, - and _)</Trans>
            </span>
            <input
              dir="ltr"
              maxLength={48}
              disabled={!!feature}
              data-testid="admin-beta-id"
              value={fid()}
              onInput={(e) => setFid(e.currentTarget.value.trim())}
            />
          </Field>
          <Field>
            <span>
              <Trans>Name</Trans>
            </span>
            <input
              dir="auto"
              maxLength={64}
              data-testid="admin-beta-name"
              value={fname()}
              onInput={(e) => setFname(e.currentTarget.value)}
            />
          </Field>
          <Field>
            <span>
              <Trans>What it is (optional)</Trans>
            </span>
            <textarea
              dir="auto"
              rows={2}
              maxLength={280}
              value={fabout()}
              onInput={(e) => setFabout(e.currentTarget.value)}
            />
          </Field>
          <label class="check">
            <input
              type="checkbox"
              data-testid="admin-beta-enabled"
              checked={fon()}
              onChange={(e) => setFon(e.currentTarget.checked)}
            />
            <Trans>Switched on</Trans>
          </label>
          <label class="check">
            <input
              type="checkbox"
              checked={fall()}
              onChange={(e) => setFall(e.currentTarget.checked)}
            />
            <Trans>For every tester, not only those given it</Trans>
          </label>
        </>
      ),
      fieldsReady: () =>
        FEATURE_ID.test(fid()) &&
        fname().trim().length >= 2 &&
        fname().trim().length <= 64,
      run: () =>
        staff.saveBetaFeature({
          id: fid(),
          name: fname().trim(),
          description: fabout().trim() || null,
          enabled: fon(),
          all_testers: fall(),
        }),
      done: reloadFeatures,
    });
  }

  function toggle(feature: BetaFeature) {
    actions.ask({
      title: feature.enabled
        ? t`Switch the feature off`
        : t`Switch the feature on`,
      summary: feature.enabled
        ? t`${feature.name}: testers lose it now.`
        : t`${feature.name}: testers given it get it now.`,
      run: () =>
        staff.saveBetaFeature({
          id: feature._id,
          name: feature.name,
          description: feature.description,
          enabled: !feature.enabled,
          all_testers: feature.all_testers,
        }),
      done: reloadFeatures,
    });
  }

  // a member change in the confirm step
  const [who, setWho] = createSignal<UserRow>();
  const [given, setGiven] = createSignal<string[]>([]);
  const [memberNote, setMemberNote] = createSignal("");

  const featureChoice = () => (
    <Field as="div">
      <span>
        <Trans>Features they get</Trans>
      </span>
      <Loaded data={features}>
        {(list) => (
          <For each={list}>
            {(f) => (
              <label class="check">
                <input
                  type="checkbox"
                  checked={given().includes(f._id)}
                  onChange={(e) =>
                    setGiven(
                      e.currentTarget.checked
                        ? [...given(), f._id]
                        : given().filter((id) => id !== f._id),
                    )
                  }
                />
                <bdi>{f.name}</bdi>
              </label>
            )}
          </For>
        )}
      </Loaded>
    </Field>
  );

  const actionWords = (action: BetaMemberAction) =>
    ({
      invite: t`Invite to the beta`,
      approve: t`Let them in`,
      remove: t`Take them out of the beta`,
      complete: t`Mark the beta as finished for them`,
      features: t`Change their features`,
    })[action];

  function memberChange(action: BetaMemberAction, member?: BetaMember) {
    setWho(undefined);
    setGiven(member?.features ?? []);
    setMemberNote("");
    const name = member
      ? `${member.user.username}#${member.user.discriminator}`
      : "";
    const withFeatures = ["invite", "approve", "features"].includes(action);
    actions.ask({
      title: actionWords(action),
      summary: member
        ? `${actionWords(action)}: ${name}`
        : t`Ask someone to test features before everyone else`,
      fields: () => (
        <>
          <Show when={!member}>
            <Field as="div">
              <span>
                <Trans>Who</Trans>
              </span>
              <PersonPicker
                api={props.api}
                onEnded={props.onEnded}
                picked={who()}
                onPick={setWho}
                testid="admin-beta-who"
              />
            </Field>
          </Show>
          <Show when={withFeatures}>{featureChoice()}</Show>
          <Field>
            <span>
              <Trans>Note (optional, they may read it)</Trans>
            </span>
            <textarea
              dir="auto"
              rows={2}
              maxLength={500}
              value={memberNote()}
              onInput={(e) => setMemberNote(e.currentTarget.value)}
            />
          </Field>
        </>
      ),
      fieldsReady: () => !!member || !!who(),
      run: () =>
        staff.betaMember(
          member ? member.user._id : who()!.id,
          action,
          withFeatures ? given() : undefined,
          memberNote().trim(),
        ),
      done: reloadMembers,
    });
  }

  const statusName = (value: string) =>
    ({
      Requested: t`Asked to join`,
      Invited: t`Invited`,
      Active: t`Testing`,
      Removed: t`Taken out`,
      Completed: t`Finished`,
    })[value] ?? value;

  return (
    <Stack data-testid="admin-beta">
      <actions.Done />
      <Box
        title={t`Beta features`}
        testid="admin-beta-features"
        aside={
          <Show when={manage()}>
            <ActionButton testid="admin-beta-add" onClick={() => editFeature()}>
              <Trans>Add a feature</Trans>
            </ActionButton>
          </Show>
        }
      >
        <Loaded data={features}>
          {(list) => (
            <Show
              when={list.length}
              fallback={
                <Muted>
                  <Trans>No beta features yet.</Trans>
                </Muted>
              }
            >
              <Rows>
                <For each={list}>
                  {(f) => (
                    <li>
                      <div data-testid="admin-beta-feature">
                        <span class="grow">
                          <strong>
                            <bdi>{f.name}</bdi>
                          </strong>{" "}
                          <small>
                            <code>{f._id}</code>
                          </small>
                          <Show when={f.description}>
                            <br />
                            <small>
                              <bdi>{f.description}</bdi>
                            </small>
                          </Show>
                        </span>
                        <Show when={f.all_testers}>
                          <Status tone="info">
                            <Trans>Every tester</Trans>
                          </Status>
                        </Show>
                        <Status tone={f.enabled ? "good" : "neutral"}>
                          {f.enabled ? t`On` : t`Off`}
                        </Status>
                        <Show when={manage()}>
                          <Buttons>
                            <ActionButton
                              testid="admin-beta-toggle"
                              onClick={() => toggle(f)}
                            >
                              {f.enabled ? t`Switch off` : t`Switch on`}
                            </ActionButton>
                            <ActionButton onClick={() => editFeature(f)}>
                              <Trans>Change</Trans>
                            </ActionButton>
                          </Buttons>
                        </Show>
                      </div>
                    </li>
                  )}
                </For>
              </Rows>
            </Show>
          )}
        </Loaded>
      </Box>
      <Box
        title={t`Testers`}
        testid="admin-beta-members"
        aside={
          <Show when={manage()}>
            <ActionButton
              testid="admin-beta-invite"
              onClick={() => memberChange("invite")}
            >
              <Trans>Invite someone</Trans>
            </ActionButton>
          </Show>
        }
      >
        <Tabs
          value={status()}
          onChange={(value) => setStatus(() => value)}
          tabs={[
            { id: "Requested", label: statusName("Requested") },
            { id: "Invited", label: statusName("Invited") },
            { id: "Active", label: statusName("Active") },
            { id: "Completed", label: statusName("Completed") },
            { id: "Removed", label: statusName("Removed") },
            { id: "all", label: t`All` },
          ]}
        />
        <Loaded data={members}>
          {(list) => (
            <Show
              when={list.length}
              fallback={
                <Muted>
                  <Trans>Nobody here.</Trans>
                </Muted>
              }
            >
              <Rows>
                <For each={list}>
                  {(m) => (
                    <li>
                      <div data-testid="admin-beta-member">
                        <span class="grow">
                          <EntityLink to={`users/${m.user._id}`} go={props.go}>
                            {m.user.display_name ?? m.user.username}
                          </EntityLink>
                          <br />
                          <small>
                            <bdi>
                              @{m.user.username}#{m.user.discriminator}
                            </bdi>{" "}
                            · <Ago ms={m.joined_at ?? m.created_at} /> ·{" "}
                            <Trans>{num(m.contributions)} reports</Trans>
                          </small>
                        </span>
                        <Status tone={toneOf(m.status)}>
                          {statusName(m.status)}
                        </Status>
                        <Show when={manage()}>
                          <Buttons>
                            <Show when={m.status === "Requested"}>
                              <ActionButton
                                primary
                                onClick={() => memberChange("approve", m)}
                              >
                                <Trans>Let in</Trans>
                              </ActionButton>
                            </Show>
                            <Show when={m.status === "Active"}>
                              <ActionButton
                                onClick={() => memberChange("features", m)}
                              >
                                <Trans>Features</Trans>
                              </ActionButton>
                              <ActionButton
                                onClick={() => memberChange("complete", m)}
                              >
                                <Trans>Finished</Trans>
                              </ActionButton>
                            </Show>
                            <Show
                              when={
                                m.status !== "Removed" &&
                                m.status !== "Completed"
                              }
                            >
                              <ActionButton
                                danger
                                onClick={() => memberChange("remove", m)}
                              >
                                <Trans>Take out</Trans>
                              </ActionButton>
                            </Show>
                          </Buttons>
                        </Show>
                      </div>
                    </li>
                  )}
                </For>
              </Rows>
            </Show>
          )}
        </Loaded>
      </Box>
      <actions.Dialog />
    </Stack>
  );
}
