import { For, Show, createMemo, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { Dialog, DialogProps } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { useModals } from "..";
import {
  openForms,
  serverForms,
} from "../../../src/interface/applications/store";
import { useApply } from "../../../src/interface/applications/useApply";
import { Modals } from "../types";

/**
 * Choose what to apply for, in a server with several open forms (opened
 * from the server menu's Apply, or a panel without a form). The chosen
 * form then opens in the form window.
 *
 * [clipboard] Apply
 * What do you want to apply for?
 * ( ) Staff
 * ( ) Streamer partner
 * [                    Cancel  [ Continue ] ]
 */
export function ApplyApplicationModal(
  props: DialogProps & Modals & { type: "apply_application" },
) {
  const { t } = useLingui();
  const client = useClient();
  const { showError } = useModals();
  const apply = useApply();

  const forms = createMemo(() =>
    openForms(serverForms(client(), props.server.id)),
  );
  const [chosen, setChosen] = createSignal<string>();

  return (
    <Dialog
      size="sm"
      iconName="file-pen"
      show={props.show}
      onClose={props.onClose}
      title={<Trans context="server applications">Apply</Trans>}
      description={<Trans>What do you want to apply for?</Trans>}
      actions={[
        { text: <Trans>Cancel</Trans> },
        {
          text: <Trans>Continue</Trans>,
          isDisabled: !chosen(),
          onClick: () => {
            const form = chosen();
            if (form)
              apply(props.server.id, form, props.channelId).catch(showError);
          },
        },
      ]}
    >
      <Show
        when={forms().length}
        fallback={
          <Note role="status" data-testid="apply-none">
            <Trans>This server has no open forms right now.</Trans>
          </Note>
        }
      >
        <Kinds
          role="radiogroup"
          aria-label={t`Forms`}
          data-testid="apply-forms"
        >
          <For each={forms()}>
            {(form) => (
              <Kind
                type="button"
                role="radio"
                aria-checked={chosen() === form._id}
                data-testid={`apply-choose-${form._id}`}
                onClick={() => setChosen(form._id)}
              >
                <Tile aria-hidden="true">
                  <Icon name="file-text" size={20} />
                </Tile>
                <KindName dir="auto">
                  {form.title}
                  <Show when={form.description}>
                    <KindLine>{form.description}</KindLine>
                  </Show>
                </KindName>
                <Dot aria-hidden="true">
                  <Icon name="check" size={12} />
                </Dot>
              </Kind>
            )}
          </For>
        </Kinds>
      </Show>
    </Dialog>
  );
}

const Note = styled("p", {
  base: {
    margin: 0,
    fontSize: "14px",
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
  },
});

/**
 * The forms as separate choice cards, the same as the tournament formats
 * (owner, 2026-12-08: the list in a box did not match the dialog): each on
 * the field colour, the chosen one outlined in the accent with a filled mark
 */
const Kinds = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
  },
});

const Kind = styled("button", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "14px",
    minHeight: "68px",
    padding: "14px",
    borderRadius: "var(--z-shape-inner, 12px)",
    // the same choice card as in Settings (owner, 2026-12-08: one design
    // for every box): the box colour, chosen = the field colour + accent line
    border: "1px solid var(--z-card-border, var(--z-border-subtle))",
    background: "var(--z-card-bg, var(--z-bg-raised))",
    color: "var(--z-fg-primary)",
    fontFamily: "inherit",
    fontSize: "14px",
    lineHeight: "20px",
    textAlign: "start",
    cursor: "pointer",
    transition:
      "border-color 120ms ease, background 120ms ease, box-shadow 120ms ease",
    _motionReduce: { transition: "none" },
    _hover: {
      background: "var(--z-card-bg-hover, var(--z-card-bg))",
    },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
    "&[aria-checked=true]": {
      borderColor: "var(--z-accent)",
      background: "var(--z-field-bg, var(--z-bg-input))",
      boxShadow: "0 0 0 1px var(--z-accent)",
    },
  },
});

/** The radio mark: a ring, filled with a tick when chosen */
const Dot = styled("span", {
  base: {
    flexShrink: 0,
    display: "grid",
    placeItems: "center",
    width: "20px",
    height: "20px",
    borderRadius: "50%",
    border: "1.5px solid var(--z-field-border-hover, var(--z-fg-muted))",
    boxSizing: "border-box",
    color: "transparent",
    "--z-icon-color": "currentColor",
    transition: "background 120ms ease, border-color 120ms ease",
    _motionReduce: { transition: "none" },
    "[aria-checked=true] > &": {
      borderColor: "var(--z-accent)",
      background: "var(--z-accent)",
      color: "#FFFFFF",
    },
  },
});

const KindName = styled("span", {
  base: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    fontWeight: 650,
    overflowWrap: "anywhere",
  },
});

/** The form's mark: a quiet tile, in the accent once chosen */
const Tile = styled("span", {
  base: {
    flexShrink: 0,
    display: "grid",
    placeItems: "center",
    width: "40px",
    height: "40px",
    borderRadius: "var(--z-shape-control, 10px)",
    background: "color-mix(in srgb, var(--z-fg-primary) 6%, transparent)",
    color: "var(--z-fg-secondary)",
    "--z-icon-color": "currentColor",
    transition: "background 120ms ease, color 120ms ease",
    "[aria-checked=true] > &": {
      color: "var(--z-accent-text, var(--z-accent))",
      background: "color-mix(in srgb, var(--z-accent) 14%, transparent)",
    },
  },
});

const KindLine = styled("span", {
  base: {
    display: "block",
    fontSize: "13px",
    lineHeight: "18px",
    fontWeight: 400,
    color: "var(--z-fg-secondary)",
  },
});
