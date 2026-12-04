import type { Component, ComponentBlock, Kind, Place } from "./design";
import { actionsMenu, kindsMenu } from "./design";

export type TemplateWords = {
  panelTitle: string;
  panelBody: string;
  panelPick: string;
  openButton: string;
  welcomeTitle: string;
  welcomeBody: string;
  actionsPick: string;
  close: string;
  claim: string;
  transcript: string;
  /** The help desk: a title with the server's name, a line at the end */
  deskTitle?: string;
  deskFooter?: string;
  /** "Opened by {user}" under a ticket's title */
  openedBy?: string;
  /** A reminder, a closed ticket and the filled-in form */
  remind?: string;
  reminderBody?: string;
  reopen?: string;
  delete?: string;
  closedTitle?: string;
  closedBy?: string;
  /** A ticket opened again, taken by the staff, deleted (in the log) */
  reopenedBody?: string;
  claimedBody?: string;
  deletedBody?: string;
};

export type Template = {
  id: string;
  name: string;
  build: () => ComponentBlock[];
};

const ACCENT = "#E0195F";

/**
 * Starting points: a card the owner then changes in every way, never a
 * fixed layout
 */
export function templates(
  place: Place,
  kinds: Kind[],
  words: TemplateWords,
  names: {
    card: string;
    buttons: string;
    menu: string;
    plain: string;
    desk?: string;
  },
): Template[] {
  if (place === "panel") {
    const openButtons = (): ComponentBlock => ({
      type: "ActionRow",
      components: (kinds.length ? kinds.slice(0, 5) : [undefined]).map(
        (kind, i) => ({
          type: "Button",
          style: i === 0 ? "Primary" : "Secondary",
          label: kind?.name ?? words.openButton,
          ...(kind?.emoji ? { emoji: kind.emoji } : {}),
          custom_id: kind ? `zt:open:${kind.id}` : "zt:open",
        }),
      ),
    });
    // every kind on its own line: what members can open, before they choose
    const kindLines = kinds
      .slice(0, 10)
      .map(
        (kind) =>
          `${kind.emoji ? `${kind.emoji} ` : "• "}**${kind.name}**${kind.description ? ` — ${kind.description}` : ""}`,
      )
      .join("\n");
    const desk: Template[] = names.desk
      ? [
          {
            id: "desk",
            name: names.desk,
            build: () => [
              {
                type: "Container",
                accent: ACCENT,
                components: [
                  { type: "Text", content: `## 🎫 ${words.deskTitle ?? words.panelTitle}` },
                  { type: "Text", content: words.panelBody },
                  ...(kindLines
                    ? ([
                        { type: "Separator", divider: true, spacing: "Small" },
                        { type: "Text", content: kindLines },
                      ] as ComponentBlock[])
                    : []),
                  { type: "Separator", divider: true, spacing: "Large" },
                  kinds.length
                    ? {
                        type: "ActionRow",
                        components: [kindsMenu(kinds, words.panelPick)],
                      }
                    : openButtons(),
                  ...(words.deskFooter
                    ? ([{ type: "Text", content: `*${words.deskFooter}*` }] as ComponentBlock[])
                    : []),
                ],
              },
            ],
          },
        ]
      : [];
    return [
      ...desk,
      {
        id: "menu",
        name: names.menu,
        build: () => [
          {
            type: "Container",
            accent: ACCENT,
            components: [
              { type: "Text", content: `## ${words.panelTitle}` },
              { type: "Text", content: words.panelBody },
              { type: "Separator", divider: true },
              kinds.length
                ? {
                    type: "ActionRow",
                    components: [kindsMenu(kinds, words.panelPick)],
                  }
                : openButtons(),
            ],
          },
        ],
      },
      {
        id: "buttons",
        name: names.buttons,
        build: () => [
          {
            type: "Container",
            accent: ACCENT,
            components: [
              { type: "Text", content: `## ${words.panelTitle}` },
              { type: "Text", content: words.panelBody },
              openButtons(),
            ],
          },
        ],
      },
      {
        id: "plain",
        name: names.plain,
        build: () => [
          { type: "Text", content: `**${words.panelTitle}**\n${words.panelBody}` },
          {
            type: "ActionRow",
            components: [
              {
                type: "Button",
                style: "Primary",
                label: words.openButton,
                emoji: "🎫",
                custom_id: "zt:open",
              },
            ],
          },
        ],
      },
    ];
  }

  if (place === "reminder") {
    const body = words.reminderBody ?? "";
    return [
      {
        id: "card",
        name: names.desk ?? names.card,
        build: () => [
          {
            type: "Container",
            accent: "#F0B232",
            components: [
              { type: "Text", content: `### ⏰ ${body}` },
              {
                type: "ActionRow",
                components: [
                  {
                    type: "Button",
                    style: "Danger",
                    label: words.close,
                    emoji: "🔒",
                    custom_id: "zt:close",
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        id: "plain",
        name: names.plain,
        build: () => [{ type: "Text", content: `⏰ ${body}` }],
      },
    ];
  }

  if (place === "reopened" || place === "claimed" || place === "deleted") {
    const [emoji, accent, body] =
      place === "reopened"
        ? ["🔓", "#23A55A", words.reopenedBody ?? ""]
        : place === "claimed"
          ? ["🙋", "#5865F2", words.claimedBody ?? ""]
          : ["🗑️", "#DA373C", words.deletedBody ?? ""];
    return [
      {
        id: "card",
        name: names.desk ?? names.card,
        build: () => [
          {
            type: "Container",
            accent,
            components: [{ type: "Text", content: `${emoji} ${body}` }],
          },
        ],
      },
      {
        id: "plain",
        name: names.plain,
        build: () => [{ type: "Text", content: `${emoji} ${body}` }],
      },
    ];
  }

  if (place === "closed") {
    const button = (
      action: "reopen" | "transcript" | "delete",
      label: string | undefined,
      emoji: string,
      style: "Secondary" | "Danger" | "Success",
    ): Extract<Component, { type: "Button" }> => ({
      type: "Button",
      style,
      label,
      emoji,
      custom_id: `zt:${action}`,
    });
    return [
      {
        id: "card",
        name: names.desk ?? names.card,
        build: () => [
          {
            type: "Container",
            accent: "#5865F2",
            components: [
              { type: "Text", content: `### 🔒 ${words.closedTitle ?? ""}` },
              { type: "Text", content: `-# ${words.closedBy ?? ""}` },
              { type: "Separator", divider: true, spacing: "Small" },
              {
                type: "ActionRow",
                components: [
                  button("reopen", words.reopen, "🔓", "Success"),
                  button("transcript", words.transcript, "📄", "Secondary"),
                  button("delete", words.delete, "🗑️", "Danger"),
                ],
              },
            ],
          },
        ],
      },
      {
        id: "menu",
        name: names.menu,
        build: () => [
          { type: "Text", content: `🔒 ${words.closedBy ?? ""}` },
          {
            type: "ActionRow",
            components: [
              actionsMenu(
                words.actionsPick,
                {
                  reopen: words.reopen,
                  transcript: words.transcript,
                  delete: words.delete,
                },
                ["reopen", "transcript", "delete"],
              ),
            ],
          },
        ],
      },
    ];
  }

  if (place === "answers") {
    return [
      {
        id: "card",
        name: names.desk ?? names.card,
        build: () => [
          {
            type: "Container",
            accent: ACCENT,
            components: [
              { type: "Text", content: "### 📝 {form.title}" },
              { type: "Separator", divider: true, spacing: "Small" },
              { type: "Text", content: "{answers}" },
            ],
          },
        ],
      },
      {
        id: "plain",
        name: names.plain,
        build: () => [{ type: "Text", content: "{answers}" }],
      },
    ];
  }

  const labels = {
    remind: words.remind,
    close: words.close,
    claim: words.claim,
    transcript: words.transcript,
  };
  const ticketDesk: Template[] = names.desk
    ? [
        {
          id: "desk",
          name: names.desk,
          build: () => [
            {
              type: "Container",
              accent: ACCENT,
              components: [
                { type: "Text", content: `## 🎫 ${words.welcomeTitle}` },
                ...(words.openedBy
                  ? ([{ type: "Text", content: `*${words.openedBy}*` }] as ComponentBlock[])
                  : []),
                { type: "Separator", divider: true, spacing: "Small" },
                { type: "Text", content: words.welcomeBody },
                { type: "Separator", divider: true, spacing: "Large" },
                {
                  type: "ActionRow",
                  components: [
                    {
                      type: "Button",
                      style: "Danger",
                      label: words.close,
                      emoji: "🔒",
                      custom_id: "zt:close",
                    },
                    {
                      type: "Button",
                      style: "Primary",
                      label: words.claim,
                      emoji: "🙋",
                      custom_id: "zt:claim",
                    },
                    {
                      type: "Button",
                      style: "Secondary",
                      label: words.transcript,
                      emoji: "📄",
                      custom_id: "zt:transcript",
                    },
                  ],
                },
              ],
            },
          ],
        },
      ]
    : [];
  return [
    ...ticketDesk,
    {
      id: "card",
      name: names.card,
      build: () => [
        {
          type: "Container",
          accent: ACCENT,
          components: [
            { type: "Text", content: `## ${words.welcomeTitle}` },
            { type: "Text", content: words.welcomeBody },
            { type: "Separator", divider: true },
            {
              type: "ActionRow",
              components: [
                {
                  type: "Button",
                  style: "Danger",
                  label: words.close,
                  emoji: "🔒",
                  custom_id: "zt:close",
                },
                {
                  type: "Button",
                  style: "Secondary",
                  label: words.claim,
                  emoji: "🙋",
                  custom_id: "zt:claim",
                },
              ],
            },
          ],
        },
      ],
    },
    {
      id: "menu",
      name: names.menu,
      build: () => [
        {
          type: "Container",
          accent: ACCENT,
          components: [
            { type: "Text", content: `## ${words.welcomeTitle}` },
            { type: "Text", content: words.welcomeBody },
            {
              type: "ActionRow",
              components: [actionsMenu(words.actionsPick, labels)],
            },
          ],
        },
      ],
    },
    {
      id: "plain",
      name: names.plain,
      build: () => [
        { type: "Text", content: words.welcomeBody },
        {
          type: "ActionRow",
          components: [
            {
              type: "Button",
              style: "Danger",
              label: words.close,
              custom_id: "zt:close",
            },
          ],
        },
      ],
    },
  ];
}
