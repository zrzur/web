import { For, Show, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import {
  type WearableServerTag,
  serverFileUrl,
  serverTagApi,
  serverTagOf,
  setServerTagOf,
} from "@revolt/client/serverTags";
import { TranslatedError } from "@revolt/i18n/errors";
import { Avatar, SettingsRow, SettingsSection } from "@revolt/ui";
import { ServerTag } from "@revolt/ui/components/features/profiles/ServerTag";
import { Icon } from "@revolt/ui/icons/Icon";

/**
 * Server tag (proposal 0025, like Discord's Server Tags): which of your
 * servers' tags stands after your name in chats, member lists, mentions
 * and your profile, one at a time, with a live preview. Choosing a row
 * wears it at once; ✕ takes it off.
 */
export function ServerTagSetting() {
  const { t } = useLingui();
  const client = useClient();
  const me = () => client().user?.id ?? "";

  const [tags] = createResource(me, () =>
    serverTagApi(client())
      .wearable()
      .catch(() => [] as WearableServerTag[]),
  );
  const [saving, setSaving] = createSignal(false);
  const [error, setError] = createSignal<unknown>();

  const worn = () => serverTagOf(me()) ?? null;
  const media = () => client().configuration?.features.autumn.url;

  /** Wear this tag (or, null, none): at once on screen, back if refused */
  async function wear(tag: WearableServerTag | null) {
    const before = worn();
    if ((tag?.server ?? null) === (before?.server ?? null)) return;
    setSaving(true);
    setError(undefined);
    setServerTagOf(
      me(),
      tag
        ? {
            server: tag.server,
            tag: tag.tag,
            badge: tag.badge,
            colour: tag.colour,
          }
        : null,
    );
    try {
      await serverTagApi(client()).wear(tag?.server ?? null);
    } catch (err) {
      setServerTagOf(me(), before);
      setError(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <SettingsSection
      title={<Trans>Server tag</Trans>}
      description={
        <Trans>
          The tag of one of your servers after your name, in chats, member lists
          and your profile.
        </Trans>
      }
    >
      <SettingsRow
        icon={<Icon name="eye" size={20} />}
        title={<Trans>Preview</Trans>}
        description={
          <Preview data-testid="server-tag-preview">
            <bdi dir="auto">{client().user?.displayName}</bdi>
            <ServerTag look={worn()} inert />
          </Preview>
        }
      />
      <Show
        when={tags()?.length}
        fallback={
          <Show when={!tags.loading}>
            <SettingsRow
              data-testid="server-tag-none"
              icon={<Icon name="identification-badge" size={20} />}
              title={<Trans>No server tags yet</Trans>}
              description={
                <Trans>
                  When a server you are in turns on its tag, you can wear it
                  here.
                </Trans>
              }
            />
          </Show>
        }
      >
        <For each={tags()}>
          {(tag) => (
            <SettingsRow
              data-testid={`server-tag-row-${tag.server}`}
              disabled={saving()}
              onClick={() => void wear(tag)}
              navigational
              icon={
                <IconBox>
                  <Avatar
                    size={28}
                    shape="rounded-square"
                    src={serverFileUrl(media(), tag.server_icon, "icons")}
                    fallback={tag.server_name}
                    fallbackBackground={false}
                  />
                </IconBox>
              }
              title={
                <Named>
                  <bdi dir="auto">{tag.server_name}</bdi>
                  <ServerTag look={tag} inert />
                </Named>
              }
              description={
                <Show
                  when={worn()?.server === tag.server}
                  fallback={<Trans>Not beside your name.</Trans>}
                >
                  <Trans>Beside your name everywhere.</Trans>
                </Show>
              }
              control={() => (
                <Show
                  when={worn()?.server === tag.server}
                  fallback={
                    <Choice aria-hidden="true">
                      <Icon name="circle" size={20} />
                    </Choice>
                  }
                >
                  <Worn>
                    <Icon name="check-circle" size={20} />
                    <button
                      type="button"
                      data-testid="server-tag-remove"
                      aria-label={t`Stop wearing the tag of ${tag.server_name}`}
                      disabled={saving()}
                      onClick={(event) => {
                        event.stopPropagation();
                        void wear(null);
                      }}
                    >
                      <Icon name="x" size={16} />
                    </button>
                  </Worn>
                </Show>
              )}
            />
          )}
        </For>
      </Show>
      <Show when={error()}>
        <Problem role="alert">
          <TranslatedError error={error()} />
        </Problem>
      </Show>
    </SettingsSection>
  );
}

/**
 * A row of its own, so it starts on the reading side: inline, it followed
 * the direction of the name in it and slipped to the left in Arabic
 */
/** The server's icon, on a visible tile when it has no picture (the
 * initials would sit on the card's own colour otherwise) */
const IconBox = styled("span", {
  base: {
    display: "inline-flex",
    flexShrink: 0,
    borderRadius: "var(--borderRadius-md)",
    overflow: "hidden",
    background: "var(--md-sys-color-surface-container-highest)",
  },
});

const Preview = styled("span", {
  base: {
    display: "flex",
    justifyContent: "flex-start",
    alignItems: "center",
    gap: "6px",
    "--team-tag-space": "0px",
    minHeight: "22px",
    fontWeight: 600,
    color: "var(--z-fg-primary)",
  },
});

const Named = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    "--team-tag-space": "0px",
    minWidth: 0,
    "& bdi": {
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
  },
});

const Choice = styled("span", {
  base: {
    display: "inline-flex",
    "--z-icon-color": "var(--z-fg-muted)",
  },
});

const Worn = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    "--z-icon-color": "var(--z-accent)",
    "& button": {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      width: "28px",
      height: "28px",
      padding: 0,
      border: "none",
      borderRadius: "8px",
      background: "none",
      color: "var(--z-fg-secondary)",
      "--z-icon-color": "currentColor",
      cursor: "pointer",
      _hover: {
        background: "color-mix(in srgb, var(--z-fg-primary) 8%, transparent)",
        color: "var(--z-fg-primary)",
      },
      _focusVisible: {
        outline: "2px solid var(--z-focus)",
        outlineOffset: "1px",
      },
      _disabled: { opacity: 0.5, cursor: "default" },
    },
  },
});

const Problem = styled("p", {
  base: {
    margin: 0,
    padding: "0 16px 12px",
    fontSize: "13px",
    color: "var(--z-danger)",
  },
});
