/**
 * Settings › Appearance › Screen layout (proposal 0038): off unless turned
 * on; the window in parts, arranged by hand or from a ready arrangement.
 * Kept on this device only. The same page as the desktop app's
 * (ui/settings/screen_layout.rs), less what only it has: a layout per
 * screen, the chat tower, the frame around the parts.
 */
import { For, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { useArrangementName } from "@revolt/app/interface/screenArrangementName";
import { startArranging } from "@revolt/app/interface/screenArranging";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { rowsOf } from "@revolt/state/stores/screenGrid";
import {
  type ArrangementId,
  type ScreenLayoutMode,
  type TextSize,
  ARRANGEMENTS,
  MAX_SETUPS,
  MAX_SETUP_NAME,
  fresh,
  wideOf,
} from "@revolt/state/stores/screenLayoutLogic";
import {
  Button,
  ChoiceCards,
  Segmented,
  SettingsRow,
  SettingsSection,
} from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

export function ScreenLayoutSettings() {
  const state = useState();
  const { t } = useLingui();
  const modals = useModals();
  const nameOf = useArrangementName();
  const [setupDraft, setSetupDraft] = createSignal("");
  /** its rows, as they are drawn small (the one built by hand as it is) */
  const shapeOf = (id: ArrangementId) =>
    rowsOf(id === "own" ? state.screenLayout.partsOf(id) : fresh(id));

  return (
    <Column>
      <SettingsSection
        title={<Trans>Tall layout</Trans>}
        description={
          <Trans>
            For a monitor turned on its side or a window taller than wide. Saved
            on this device only.
          </Trans>
        }
        bare
      >
        <ChoiceCards<ScreenLayoutMode>
          aria-label={t`Tall layout`}
          value={state.screenLayout.mode}
          onChange={(mode) => state.screenLayout.setMode(mode)}
          options={[
            {
              value: "off",
              label: <Trans>Off</Trans>,
              detail: <Trans>Always the usual layout</Trans>,
            },
            {
              value: "auto",
              label: <Trans>When the screen is tall</Trans>,
              detail: <Trans>Switches by itself when you turn it</Trans>,
            },
            {
              value: "always",
              label: <Trans>Always</Trans>,
              detail: <Trans>Even on a wide screen</Trans>,
            },
          ]}
        />
        <Show when={state.screenLayout.mode === "auto"}>
          <Note>
            <Trans>
              Turn the screen on its side, or make the window taller than wide,
              and the tall layout appears at once. Turn it back and the usual
              layout returns.
            </Trans>
          </Note>
        </Show>
      </SettingsSection>

      <SettingsSection title={<Trans>Ready arrangement</Trans>} bare>
        <Presets role="radiogroup" aria-label={t`Ready arrangement`}>
          <For each={ARRANGEMENTS}>
            {(id) => (
              <button
                type="button"
                role="radio"
                aria-checked={state.screenLayout.arrangement === id}
                class={presetCard}
                onClick={() => state.screenLayout.pick(id)}
              >
                <span class={frame}>
                  <span class={mini}>
                    <For each={shapeOf(id)}>
                      {(row) => (
                        <span style={{ "flex-grow": row.size }}>
                          <For each={row.cells}>
                            {(part) => (
                              <i style={{ "flex-grow": wideOf(part) }} />
                            )}
                          </For>
                        </span>
                      )}
                    </For>
                  </span>
                </span>
                {nameOf(id)}
              </button>
            )}
          </For>
        </Presets>
      </SettingsSection>

      <SettingsSection
        title={<Trans>Arrange it yourself</Trans>}
        description={
          <Trans>
            Move and resize every part of Zrzur, put parts beside each other,
            add widgets such as a clock, a picture or shortcuts.
          </Trans>
        }
        bare
      >
        <div>
          <Button
            size="md"
            onPress={() => {
              modals.pop();
              startArranging(state);
            }}
          >
            <Icon name="squares-four" size={18} />
            <Trans>Arrange Zrzur</Trans>
          </Button>
        </div>
      </SettingsSection>

      <SettingsSection>
        <SettingsRow
          icon={<Icon name="text-aa" size={20} />}
          title={<Trans>Text size in the parts</Trans>}
          description={
            <Trans>
              Larger text and pictures, to read the screen from further away.
            </Trans>
          }
          control={(ids) => (
            <Segmented<TextSize>
              aria-labelledby={ids.labelId}
              value={state.screenLayout.text}
              onChange={(text) => state.screenLayout.setText(text)}
              options={[
                { value: "normal", label: <Trans>Normal</Trans> },
                { value: "large", label: <Trans>Large</Trans> },
                { value: "larger", label: <Trans>Larger</Trans> },
              ]}
            />
          )}
        />
      </SettingsSection>

      <SettingsSection
        title={<Trans>Your setups</Trans>}
        description={
          <Trans>
            Save the parts as they are now under a name, such as Stream or
            Moderation, and switch back with one click. Each part's menu lists
            them too.
          </Trans>
        }
        bare
      >
        <For each={state.screenLayout.setups}>
          {(setup) => (
            <PartRow>
              <Icon name="squares-four" size={16} />
              <strong class={setupName}>
                <bdi>{setup.name}</bdi>
              </strong>
              <span style={{ flex: 1 }} />
              <button
                type="button"
                class={addButton}
                onClick={() => state.screenLayout.useSetup(setup.id)}
              >
                <Trans>Use</Trans>
              </button>
              <button
                type="button"
                class={iconButton}
                aria-label={t`Forget the setup ${setup.name}`}
                onClick={() => state.screenLayout.removeSetup(setup.id)}
              >
                <Icon name="trash" size={16} />
              </button>
            </PartRow>
          )}
        </For>
        <form
          class={setupForm}
          onSubmit={(event) => {
            event.preventDefault();
            if (!setupDraft().trim()) return;
            state.screenLayout.saveSetup(setupDraft());
            setSetupDraft("");
          }}
        >
          <input
            value={setupDraft()}
            maxLength={MAX_SETUP_NAME}
            aria-label={t`Name of the setup`}
            placeholder={t`Name, such as Stream`}
            onInput={(event) => setSetupDraft(event.currentTarget.value)}
          />
          <Button
            type="submit"
            variant="tonal"
            size="md"
            isDisabled={
              !setupDraft().trim() ||
              (state.screenLayout.setups.length >= MAX_SETUPS &&
                !state.screenLayout.setups.some(
                  (setup) =>
                    setup.name.toLowerCase() ===
                    setupDraft().trim().toLowerCase(),
                ))
            }
          >
            <Trans>Save the parts as a setup</Trans>
          </Button>
        </form>
        <Show when={state.screenLayout.setups.length >= MAX_SETUPS}>
          <Note>
            <Trans>
              Six setups is the most. Forget one to save another, or save under
              the same name to replace it.
            </Trans>
          </Note>
        </Show>
      </SettingsSection>
    </Column>
  );
}

const Column = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "24px" },
});

const Note = styled("p", {
  base: {
    margin: "4px 0 8px",
    color: "var(--z-fg-muted)",
    fontSize: "13px",
    lineHeight: 1.5,
  },
});

const Presets = styled("div", {
  base: { display: "flex", flexWrap: "wrap", gap: "12px" },
});

const frame = css({
  boxSizing: "border-box",
  width: "96px",
  padding: "3px",
  borderRadius: "10px",
  border: "2px solid var(--z-border-subtle)",
  transition: "border-color var(--z-motion-fast, 120ms)",
});

/** A ready arrangement: its rows small, the one in use in the accent colour */
const presetCard = css({
  all: "unset",
  position: "relative",
  cursor: "pointer",
  boxSizing: "border-box",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  gap: "8px",
  width: "132px",
  borderRadius: "var(--z-radius-md, 10px)",
  textAlign: "center",
  fontSize: "13px",
  lineHeight: "18px",
  color: "var(--z-fg-secondary)",
  "&:hover > span": { borderColor: "var(--z-fg-muted)" },
  "&[aria-checked='true']": {
    fontWeight: 700,
    color: "var(--z-fg-primary)",
    "& > span": { borderColor: "var(--z-accent)" },
  },
  _focusVisible: { outline: "2px solid var(--z-focus, var(--z-accent))" },
});

const mini = css({
  boxSizing: "border-box",
  display: "flex",
  flexDirection: "column",
  gap: "3px",
  height: "150px",
  padding: "4px",
  borderRadius: "7px",
  background: "var(--z-bg-input)",
  "& > span": {
    display: "flex",
    gap: "3px",
    flexBasis: 0,
    minHeight: "3px",
  },
  "& i": {
    flexBasis: 0,
    borderRadius: "3px",
    background: "var(--z-border-strong)",
  },
});

const PartRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "8px 12px",
    marginBottom: "8px",
    borderRadius: "var(--z-radius-sm, 6px)",
    border: "1px solid var(--z-border-subtle)",
    background: "var(--z-card-bg, var(--z-bg-raised))",
  },
});

const iconButton = css({
  all: "unset",
  position: "relative",
  cursor: "pointer",
  display: "grid",
  placeItems: "center",
  width: "30px",
  height: "30px",
  borderRadius: "var(--z-radius-sm, 6px)",
  color: "var(--z-fg-muted)",
  _hover: { background: "var(--z-nav-hover)", color: "var(--z-fg-primary)" },
  _disabled: { opacity: 0.35, cursor: "default", background: "transparent" },
  _focusVisible: { outline: "2px solid var(--z-focus, var(--z-accent))" },
});

const addButton = css({
  all: "unset",
  position: "relative",
  cursor: "pointer",
  alignSelf: "flex-start",
  padding: "6px 2px",
  color: "var(--z-accent-text, var(--z-accent))",
  fontWeight: 600,
  fontSize: "14px",
  _hover: { textDecoration: "underline" },
  _focusVisible: { outline: "2px solid var(--z-focus, var(--z-accent))" },
});

const setupName = css({
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
});

const setupForm = css({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: "12px",
  "& input": {
    flex: "1 1 200px",
    minWidth: 0,
    height: "36px",
    padding: "0 10px",
    borderRadius: "var(--z-radius-sm, 6px)",
    border: "1px solid var(--z-border-subtle)",
    background: "var(--z-bg-input, var(--z-bg-shell))",
    color: "var(--z-fg-primary)",
    font: "inherit",
    _focusVisible: { outline: "2px solid var(--z-focus, var(--z-accent))" },
  },
  "& button:disabled": { opacity: 0.4, cursor: "default" },
});
