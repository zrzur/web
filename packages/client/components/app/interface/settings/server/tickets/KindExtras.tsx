import { For, Show } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { FloatingSelect, MenuItem, Toggle } from "@revolt/ui";

import type { TicketForm } from "./api";
import type { ComponentBlock } from "./design";
import { FormBuilder } from "./FormBuilder";

/**
 * More about a kind of ticket: the category its tickets go to, and the
 * form a member fills in when opening one (what they fill in is posted as
 * a card under the first message).
 */
export function KindExtras(props: {
  server: Server;
  disabled: boolean;
  category: string;
  /** The kind's name: the form's first title */
  name: string;
  form?: TicketForm;
  onCategory: (category: string) => void;
  onForm: (form?: TicketForm) => void;
  /** A channel the form can be tried over */
  channelId?: string;
}) {
  const { t } = useLingui();

  return (
    <Extras>
      <div>
        <Label>
          <Trans>Its tickets go in</Trans>
        </Label>
        <FloatingSelect
          aria-label={t`Its tickets go in`}
          value={props.category || "server"}
          disabled={props.disabled}
          onChange={(e) => {
            const value = e.currentTarget.value;
            props.onCategory(value === "server" ? "" : value);
          }}
        >
          <MenuItem value="server">
            <Trans>The category for every ticket</Trans>
          </MenuItem>
          <For each={props.server.categories ?? []}>
            {(category) => (
              <MenuItem value={category.id}>{category.title}</MenuItem>
            )}
          </For>
        </FloatingSelect>
      </div>

      <div>
        <Line>
          <Toggle
            checked={!!props.form}
            disabled={props.disabled}
            aria-label={t`Its own form when opening`}
            data-testid="kind-form-switch"
            onChange={() =>
              props.onForm(
                props.form
                  ? undefined
                  : {
                      custom_id: "zt:form",
                      title: props.name.slice(0, 45) || t`Tell us more`,
                      components: [
                        {
                          type: "Field",
                          label: t`What do you need?`,
                          component: {
                            type: "TextInput",
                            custom_id: "need",
                            style: "Paragraph",
                            label: "",
                            required: true,
                            max_length: 1000,
                          },
                        } as ComponentBlock,
                      ],
                    },
              )
            }
          />
          <span>
            <Trans>Its own form when opening</Trans>
            <small>
              <Trans>Off: the form for every ticket, if there is one.</Trans>
            </small>
          </span>
        </Line>
        <Show when={props.form}>
          {(form) => (
            <FormBox>
              <FormBuilder
                value={form()}
                draggable
                onChange={props.onForm}
                disabled={props.disabled}
                channelId={props.channelId}
              />
            </FormBox>
          )}
        </Show>
      </div>
    </Extras>
  );
}

const Extras = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "12px" },
});

const Label = styled("span", {
  base: {
    display: "block",
    marginBottom: "6px",
    fontSize: "12px",
    fontWeight: 700,
    color: "var(--z-fg-secondary)",
  },
});

const Line = styled("label", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    fontSize: "14px",
    color: "var(--z-fg-primary)",
    "& small": {
      display: "block",
      fontSize: "12px",
      color: "var(--z-fg-secondary)",
    },
  },
});

const FormBox = styled("div", {
  base: {
    marginTop: "10px",
    paddingInlineStart: "12px",
    borderInlineStart: "2px solid var(--z-border-subtle)",
  },
});
