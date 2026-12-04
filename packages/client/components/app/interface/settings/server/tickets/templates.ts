import type { ComponentBlock, Kind, Place } from "./design";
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
  names: { card: string; buttons: string; menu: string; plain: string },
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
    return [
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

  const labels = {
    close: words.close,
    claim: words.claim,
    transcript: words.transcript,
  };
  return [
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
