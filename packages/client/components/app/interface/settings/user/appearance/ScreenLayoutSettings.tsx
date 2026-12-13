/**
 * Settings › Appearance › Screen layout (proposal 0038): off unless turned
 * on; the window in parts on top of each other, each part showing what you
 * choose. Kept on this device only.
 */
import { createSignal, For, Show } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { useState } from "@revolt/state";
import {
  type Part,
  type PartKind,
  type PresetId,
  type ScreenLayoutMode,
  type TextSize,
  MAX_PARTS,
  MAX_SETUP_NAME,
  MAX_SETUPS,
  MIN_PARTS,
  movePart,
  PART_KINDS,
  preset,
  removePart,
  setKind,
  splitPart,
} from "@revolt/state/stores/screenLayoutLogic";
import {
  FloatingSelect,
  MenuItem,
  Segmented,
  SettingsRow,
  SettingsSection,
} from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

export function ScreenLayoutSettings() {
  const state = useState();
  const { t } = useLingui();
  const parts = () => state.screenLayout.parts;
  const [setupDraft, setSetupDraft] = createSignal("");
  const save = (next: Part[]) => state.screenLayout.setParts(next);

  const kindName = (kind: PartKind) =>
    ({
      here: t`Where I am`,
      place: t`A place of its own`,
      channels: t`Channel list`,
      members: t`Members`,
      call: t`The call`,
    })[kind];

  const presets: { id: PresetId; name: string; about: string }[] = [
    {
      id: "chat",
      name: t`Chat`,
      about: t`Channel list, where you are, members`,
    },
    {
      id: "rooms",
      name: t`Two places`,
      about: t`Where you are, a second place under it, members`,
    },
    {
      id: "call",
      name: t`Call`,
      about: t`Members, the call in the middle, a channel under it`,
    },
    {
      id: "stream",
      name: t`Streaming`,
      about: t`For a screen beside the game: who speaks, the chat, the channel list`,
    },
  ];
  const presetShape = (id: PresetId) => preset(id).map((part) => part.size);

  return (
    <Column>
      <SettingsSection title={<Trans>Screen layout</Trans>}>
        <SettingsRow
          icon={<Icon name="split-view" size={20} />}
          title={<Trans>Parts on top of each other</Trans>}
          description={
            <Trans>
              For a screen turned on its side or a tall window: the window in
              parts on top of each other, each showing what you choose. Saved on
              this device only.
            </Trans>
          }
          control={(ids) => (
            <Segmented<ScreenLayoutMode>
              aria-labelledby={ids.labelId}
              value={state.screenLayout.mode}
              onChange={(mode) => state.screenLayout.setMode(mode)}
              options={[
                { value: "off", label: <Trans>Off</Trans> },
                {
                  value: "auto",
                  label: <Trans>When the screen is tall</Trans>,
                },
                { value: "tall", label: <Trans>Always</Trans> },
              ]}
            />
          )}
        />
        <Show when={state.screenLayout.mode === "auto"}>
          <Note>
            <Trans>
              Turn the screen on its side, or make the window taller than wide,
              and the parts appear at once. Turn it back and the usual layout
              returns.
            </Trans>
          </Note>
        </Show>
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

      <SettingsSection title={<Trans>Ready arrangements</Trans>}>
        <Presets>
          <For each={presets}>
            {(entry) => (
              <button
                type="button"
                class={presetCard}
                onClick={() => state.screenLayout.usePreset(entry.id)}
              >
                <span
                  class={mini}
                  style={{
                    "grid-template-rows": presetShape(entry.id)
                      .map((size) => `${size}fr`)
                      .join(" "),
                  }}
                >
                  <For each={presetShape(entry.id)}>{() => <i />}</For>
                </span>
                <strong>{entry.name}</strong>
                <small>{entry.about}</small>
              </button>
            )}
          </For>
        </Presets>
      </SettingsSection>

      <SettingsSection title={<Trans>Your setups</Trans>}>
        <Note>
          <Trans>
            Save the parts as they are now under a name, such as Stream or
            Moderation, and switch back with one click. Each part's menu lists
            them too.
          </Trans>
        </Note>
        <For each={state.screenLayout.setups}>
          {(setup) => (
            <PartRow>
              <Icon name="squares-four" size={16} />
              <strong dir="auto" class={setupName}>
                {setup.name}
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
            dir="auto"
            value={setupDraft()}
            maxLength={MAX_SETUP_NAME}
            aria-label={t`Name of the setup`}
            placeholder={t`Name, such as Stream`}
            onInput={(event) => setSetupDraft(event.currentTarget.value)}
          />
          <button
            type="submit"
            class={addButton}
            disabled={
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
          </button>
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

      <SettingsSection title={<Trans>Parts, top to bottom</Trans>}>
        <Note>
          <Trans>
            Each part has a bar at its top: choose there what it shows (a
            channel of any server, a conversation, a voice room…), split it,
            move it or fold it. Drag the line between two parts to resize them.
          </Trans>
        </Note>
        <For each={parts()}>
          {(part, index) => (
            <PartRow>
              <Num>{index() + 1}</Num>
              <div class={selectBox}>
                <FloatingSelect
                  aria-label={t`What part ${index() + 1} shows`}
                  value={part.kind}
                  onChange={(event) =>
                    save(
                      setKind(
                        parts(),
                        part.id,
                        event.currentTarget.value as PartKind,
                      ),
                    )
                  }
                >
                  <For each={PART_KINDS}>
                    {(kind) => (
                      <MenuItem value={kind}>{kindName(kind)}</MenuItem>
                    )}
                  </For>
                </FloatingSelect>
              </div>
              <span style={{ flex: 1 }} />
              <button
                type="button"
                class={iconButton}
                aria-label={t`Move up`}
                disabled={index() === 0}
                onClick={() => save(movePart(parts(), part.id, -1))}
              >
                <Icon name="caret-up" size={16} />
              </button>
              <button
                type="button"
                class={iconButton}
                aria-label={t`Move down`}
                disabled={index() === parts().length - 1}
                onClick={() => save(movePart(parts(), part.id, 1))}
              >
                <Icon name="caret-down" size={16} />
              </button>
              <button
                type="button"
                class={iconButton}
                aria-label={t`Remove this part`}
                disabled={parts().length <= MIN_PARTS || part.kind === "here"}
                onClick={() => save(removePart(parts(), part.id))}
              >
                <Icon name="trash" size={16} />
              </button>
            </PartRow>
          )}
        </For>
        <Show when={parts().length < MAX_PARTS}>
          <button
            type="button"
            class={addButton}
            onClick={() => {
              const last = parts()[parts().length - 1];
              save(splitPart(parts(), last.id, "place"));
            }}
          >
            <Trans>Add a part</Trans>
          </button>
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
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))",
    gap: "10px",
  },
});

const presetCard = css({
  all: "unset",
  position: "relative",
  cursor: "pointer",
  boxSizing: "border-box",
  display: "flex",
  flexDirection: "column",
  gap: "6px",
  padding: "12px",
  borderRadius: "var(--z-radius-md, 10px)",
  border: "1px solid var(--z-border-subtle)",
  background: "var(--z-card-bg, var(--z-bg-raised))",
  color: "var(--z-fg-primary)",
  "& small": { color: "var(--z-fg-muted)", fontSize: "12px", lineHeight: 1.4 },
  _hover: { borderColor: "var(--z-accent)" },
  _focusVisible: { outline: "2px solid var(--z-focus, var(--z-accent))" },
});

const mini = css({
  display: "grid",
  gap: "3px",
  height: "84px",
  padding: "4px",
  borderRadius: "var(--z-radius-sm, 6px)",
  background: "var(--z-bg-frame, var(--z-bg-input))",
  "& > i": {
    borderRadius: "3px",
    background: "var(--z-bg-raised, var(--z-box-bg))",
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

const Num = styled("span", {
  base: {
    width: "20px",
    color: "var(--z-accent-text, var(--z-accent))",
    fontWeight: 700,
    fontVariantNumeric: "tabular-nums",
  },
});

const selectBox = css({ width: "220px", maxWidth: "100%" });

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
