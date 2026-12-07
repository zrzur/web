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
        { text: <Trans>Cancel</Trans>, variant: "text" },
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
                <Dot aria-hidden="true" />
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

const Kinds = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    borderRadius: "var(--z-box-radius)",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
    _phone: {
      border: "none",
      background:
        "var(--z-sheet-group, color-mix(in srgb, var(--z-fg-primary) 5%, transparent))",
    },
  },
});

const Kind = styled("button", {
  base: {
    position: "relative",
    display: "flex",
    alignItems: "center",
    gap: "12px",
    minHeight: "60px",
    paddingBlock: "12px",
    paddingInline: "16px",
    border: "none",
    background: "none",
    color: "var(--z-fg-primary)",
    fontFamily: "inherit",
    fontSize: "14px",
    lineHeight: "20px",
    fontWeight: 500,
    textAlign: "start",
    cursor: "pointer",
    transition: "background-color 120ms ease",
    _motionReduce: { transition: "none" },
    "& + &::before": {
      content: "''",
      position: "absolute",
      top: 0,
      insetInline: "16px",
      height: "1px",
      background: "var(--z-border-subtle)",
    },
    _hover: { background: "var(--z-nav-hover)" },
    _focusVisible: {
      outline: "none",
      boxShadow: "inset 0 0 0 2px var(--z-focus)",
    },
    // the chosen kind is raised, never tinted; its dot says which
    "&[aria-checked=true]": { background: "var(--z-nav-selected)" },
  },
});

/** The radio mark: a ring, filled with the action colour when chosen */
const Dot = styled("span", {
  base: {
    flexShrink: 0,
    width: "18px",
    height: "18px",
    borderRadius: "50%",
    border: "2px solid var(--z-fg-muted)",
    boxSizing: "border-box",
    transition: "border-color 120ms ease, border-width 120ms ease",
    _motionReduce: { transition: "none" },
    "[aria-checked=true] > &": {
      borderColor: "var(--z-accent)",
      borderWidth: "5px",
    },
  },
});

const KindName = styled("span", {
  base: {
    flex: 1,
    minWidth: 0,
    fontWeight: 600,
    overflowWrap: "anywhere",
  },
});

/** The form's mark: a quiet square tile, as the rows in Settings */
const Tile = styled("span", {
  base: {
    flexShrink: 0,
    display: "grid",
    placeItems: "center",
    width: "36px",
    height: "36px",
    borderRadius: "var(--z-radius-md, 10px)",
    background: "var(--z-accent-muted)",
    "--z-icon-color": "var(--z-accent-text)",
  },
});

const KindLine = styled("span", {
  base: {
    display: "block",
    fontSize: "12px",
    fontWeight: 400,
    color: "var(--z-fg-secondary)",
  },
});
