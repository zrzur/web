import { For, Index, Show } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { Button, FloatingSelect, MenuItem, TextField } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

const MAX_QUESTIONS = 5;

/**
 * More about a kind of ticket: the category its tickets go to, and the
 * questions a member answers when opening one (their answers are the
 * ticket's first words, under the welcome).
 */
export function KindExtras(props: {
  server: Server;
  disabled: boolean;
  category: string;
  questions: string[];
  onCategory: (category: string) => void;
  onQuestions: (questions: string[]) => void;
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
        <Label>
          <Trans>Questions when opening (optional)</Trans>
        </Label>
        <Questions>
          <Index each={props.questions}>
            {(question, index) => (
              <Question>
                <TextField
                  aria-label={t`Question ${index + 1}`}
                  maxlength={100}
                  disabled={props.disabled}
                  value={question()}
                  placeholder={t`What is your in-game name?`}
                  onInput={(e) => {
                    const value = e.currentTarget.value;
                    props.onQuestions(
                      props.questions.map((q, i) => (i === index ? value : q)),
                    );
                  }}
                />
                <Remove
                  type="button"
                  disabled={props.disabled}
                  aria-label={t`Remove this question`}
                  title={t`Remove this question`}
                  onClick={() =>
                    props.onQuestions(
                      props.questions.filter((_, i) => i !== index),
                    )
                  }
                >
                  <Icon name="x" size={16} />
                </Remove>
              </Question>
            )}
          </Index>
          <Show when={props.questions.length < MAX_QUESTIONS}>
            <div>
              <Button
                size="sm"
                variant="text"
                isDisabled={props.disabled}
                onPress={() => props.onQuestions([...props.questions, ""])}
              >
                <Trans>Add a question</Trans>
              </Button>
            </div>
          </Show>
        </Questions>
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

const Questions = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "8px" },
});

const Question = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    "& > :first-child": { flex: 1, minWidth: 0 },
  },
});

const Remove = styled("button", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "32px",
    height: "32px",
    border: "none",
    borderRadius: "6px",
    background: "none",
    color: "var(--z-fg-muted)",
    cursor: "pointer",
    "--z-icon-color": "currentColor",
    _hover: { color: "var(--z-danger)" },
    _focusVisible: { outline: "2px solid var(--z-focus)" },
    _phone: { width: "44px", height: "44px" },
  },
});
