import { For, Show, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { FloatingSelect } from "@revolt/ui/components/design/FloatingSelect";
import { MenuItem } from "@revolt/ui/components/design/Menu";
import { sessionEnded } from "./adminApi";
import { BetaSection } from "./betaView";
import { type SectionProps, Muted, Stack, can, useChange } from "./kit";
import { Box } from "./page";
import { Actions, ConfirmChange, ErrorLine, Field } from "./parts";

/**
 * Settings: who the panel opens for (the owner and the founder only), and
 * the beta program (`platform.settings.read`, changed with
 * `platform.settings.manage`)
 */
export function SettingsSection(props: SectionProps) {
  return (
    <Stack data-testid="admin-settings">
      <Show when={props.owner}>
        <GateSection {...props} />
      </Show>
      <Show
        when={
          props.owner ||
          can(props, "platform.settings.read", "platform.settings.manage")
        }
      >
        <BetaSection {...props} />
      </Show>
    </Stack>
  );
}

/** Who the panel opens for (the owner and the founder only) */
export function GateSection(props: SectionProps) {
  const { t } = useLingui();
  const [gate, { refetch }] = createResource(() =>
    props.api.gate().catch((error) => {
      if (sessionEnded(error)) props.onEnded();
      throw error;
    }),
  );
  const [level, setLevel] = createSignal<number>();
  const [departments, setDepartments] = createSignal<string[]>();
  const [reason, setReason] = createSignal("");
  const [confirming, setConfirming] = createSignal(false);
  const [done, setDone] = createSignal(false);
  const change = useChange(props);

  const currentLevel = () => level() ?? gate()?.open_level ?? 0;
  const currentDepartments = () => departments() ?? gate()?.departments ?? [];

  const levelName = (value: number) =>
    [
      t`Closed: the owners and the founder only`,
      t`Leadership`,
      t`Heads and above`,
      t`Seniors and above`,
      t`Members and above`,
      t`Everyone on the team, trials too`,
    ][value] ?? String(value);

  const summary = () => {
    const depts = currentDepartments();
    return t`Open the panel to: ${levelName(currentLevel())}. Departments: ${
      depts.length ? depts.join(", ") : t`all`
    }. Reason: ${reason().trim()}`;
  };

  async function confirm(code: string) {
    const g = gate();
    if (!g) return;
    const ok = await change.run(code, () =>
      props.api.setGate(
        currentLevel(),
        currentDepartments(),
        g.version,
        reason().trim(),
      ),
    );
    if (ok) {
      setConfirming(false);
      setDone(true);
      setReason("");
      setLevel(undefined);
      setDepartments(undefined);
      refetch();
    }
  }

  return (
    <Show
      when={gate()}
      fallback={
        <Show
          when={gate.error}
          fallback={
            <Muted>
              <Trans>Loading…</Trans>
            </Muted>
          }
        >
          <ErrorLine>
            <Trans>The panel settings could not be loaded.</Trans>
          </ErrorLine>
        </Show>
      }
    >
      {(g) => (
        <Box title={t`Who may enter the panel`} testid="admin-gate">
          <p>
            <Trans>
              The owners and the founder always may. Opening it to a level lets
              in that rank level and everyone above it; Leadership is never held
              back by the department choice. Closing it signs everyone else out
              at once.
            </Trans>
          </p>
          <Field>
            <span>
              <Trans>Open to</Trans>
            </span>
            <FloatingSelect
              data-testid="admin-gate-level"
              value={String(currentLevel())}
              onChange={(e) => setLevel(Number(e.currentTarget.value))}
            >
              <For each={[0, 1, 2, 3, 4, 5]}>
                {(value) => (
                  <MenuItem value={String(value)}>{levelName(value)}</MenuItem>
                )}
              </For>
            </FloatingSelect>
          </Field>
          <Show when={currentLevel() > 1}>
            <Department>
              <span>
                <Trans>Departments (none chosen means all)</Trans>
              </span>
              <Choice>
                <For each={g().known_departments}>
                  {(dept) => (
                    <label>
                      <input
                        type="checkbox"
                        checked={currentDepartments().includes(dept)}
                        onChange={(e) =>
                          setDepartments(
                            e.currentTarget.checked
                              ? [...currentDepartments(), dept]
                              : currentDepartments().filter((d) => d !== dept),
                          )
                        }
                      />
                      {dept}
                    </label>
                  )}
                </For>
              </Choice>
            </Department>
          </Show>
          <Field>
            <span>
              <Trans>Reason (kept in the audit log)</Trans>
            </span>
            <textarea
              maxLength={500}
              rows={2}
              value={reason()}
              onInput={(e) => setReason(e.currentTarget.value)}
            />
          </Field>
          <Show when={done()}>
            <Done role="status">
              <Trans>Saved.</Trans>
            </Done>
          </Show>
          <Actions>
            <button
              type="button"
              data-primary
              data-testid="admin-gate-go"
              disabled={reason().trim().length === 0 || reason().length > 500}
              onClick={() => {
                change.setError(undefined);
                setDone(false);
                setConfirming(true);
              }}
            >
              <Trans>Continue</Trans>
            </button>
          </Actions>
          <Show when={confirming()}>
            <ConfirmChange
              title={t`Panel access`}
              summary={summary()}
              busy={change.busy()}
              error={change.error()}
              onConfirm={(code) => void confirm(code)}
              onCancel={() => setConfirming(false)}
            />
          </Show>
        </Box>
      )}
    </Show>
  );
}

const Department = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "8px" },
});

const Choice = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "14px",
    "& label": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      cursor: "pointer",
    },
  },
});

const Done = styled("p", {
  base: { color: "var(--z-status-success) !important", fontWeight: 600 },
});
