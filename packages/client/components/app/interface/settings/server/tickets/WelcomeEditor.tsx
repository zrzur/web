import { For, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import {
  FloatingSelect,
  MenuItem,
  SettingsRow,
  SettingsSection,
  Toggle,
} from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import type { ComponentBlock } from "./design";
import { MessageStudio } from "./MessageStudio";
import { templates } from "./templates";

type Kind = {
  id: string;
  name: string;
  emoji: string;
  description: string;
  welcome?: ComponentBlock[];
};

type WelcomeDraft = { types: Kind[]; welcome?: ComponentBlock[] };

/**
 * The first message of a new ticket, designed: one for every ticket, and,
 * where a kind needs its own, one for that kind. The server posts it in
 * the ticket with the member's name and the ticket's number filled in; its
 * buttons close, take or save the ticket. Saved with the page's save bar.
 */
export function WelcomeEditor<D extends WelcomeDraft>(props: {
  server: Server;
  draft: D;
  setDraft: (change: (now: D) => D) => void;
}) {
  const { t } = useLingui();
  // "" is every ticket; otherwise a kind's id
  const [which, setWhich] = createSignal("");

  const kind = () => props.draft.types.find((type) => type.id === which());
  const blocks = () =>
    which() ? kind()?.welcome : props.draft.welcome;

  const starter = () =>
    templates(
      "ticket",
      [],
      {
        panelTitle: "",
        panelBody: "",
        panelPick: "",
        openButton: "",
        welcomeTitle: t`Ticket ${"{ticket.number}"}`,
        welcomeBody: t`Welcome ${"{user}"}! Tell us what you need and the team will answer here.`,
        actionsPick: t`Ticket actions`,
        close: t`Close`,
        claim: t`Take ticket`,
        transcript: t`Save the conversation`,
        openedBy: t`Opened by ${"{user}"}`,
      },
      { card: "", buttons: "", menu: "", plain: "", desk: "desk" },
    )[0].build();

  function set(next: ComponentBlock[] | undefined) {
    const id = which();
    props.setDraft((now) =>
      id
        ? {
            ...now,
            types: now.types.map((type) =>
              type.id === id ? { ...type, welcome: next } : type,
            ),
          }
        : { ...now, welcome: next },
    );
  }

  return (
    <>
      <SettingsSection
        title={<Trans>First message in a ticket</Trans>}
        description={
          <Trans>
            Design what the server writes when a ticket opens. Without a
            design, the plain message from Settings is used.
          </Trans>
        }
      >
        <Show when={props.draft.types.length}>
          <Inside>
            <FieldLabel>
              <Trans>For</Trans>
            </FieldLabel>
            <FloatingSelect
              aria-label={t`For`}
              value={which()}
              onChange={(e) => setWhich(e.currentTarget.value)}
            >
              <MenuItem value="">{t`Every ticket`}</MenuItem>
              <For each={props.draft.types}>
                {(type) => (
                  <MenuItem value={type.id}>
                    {[type.emoji, type.name || t`(no name)`]
                      .filter(Boolean)
                      .join(" ")}
                  </MenuItem>
                )}
              </For>
            </FloatingSelect>
          </Inside>
        </Show>
        <SettingsRow
          icon={<Icon name="paint-brush" size={20} />}
          title={
            which() ? (
              <Trans>Its own message</Trans>
            ) : (
              <Trans>A designed message</Trans>
            )
          }
          description={
            which()
              ? t`Off: tickets of this kind get the message for every ticket.`
              : t`Off: the plain message from Settings.`
          }
          onClick={() => set(blocks() ? undefined : starter())}
          control={(ids) => (
            <Toggle
              checked={!!blocks()}
              onChange={() => set(blocks() ? undefined : starter())}
              aria-labelledby={ids.labelId}
              aria-describedby={ids.descriptionId}
              data-testid="welcome-switch"
            />
          )}
        />
      </SettingsSection>

      <Show when={blocks()}>
        {(list) => (
          <SettingsSection>
            <Inside>
              <MessageStudio
                place="ticket"
                withContent={false}
                value={{ content: "", components: list() }}
                onChange={(design) => set(design.components)}
                kinds={[]}
                server={props.server}
              />
            </Inside>
          </SettingsSection>
        )}
      </Show>
    </>
  );
}

const Inside = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    padding: "16px",
    _phone: { padding: "12px" },
  },
});

const FieldLabel = styled("span", {
  base: { fontSize: "12px", fontWeight: 700, color: "var(--z-fg-secondary)" },
});
