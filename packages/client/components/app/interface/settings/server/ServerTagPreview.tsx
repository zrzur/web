import { Show } from "solid-js";

import { Trans } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import type { ServerTag as ServerTagValue } from "@revolt/client/serverTags";
import { Avatar } from "@revolt/ui";
import { ServerTag } from "@revolt/ui/components/features/profiles/ServerTag";

/**
 * The tag as members will see it, as Discord's tag page shows it: on a
 * profile card, beside a name in chat and in the member list. It follows
 * the draft before anything is saved.
 */
export function ServerTagPreview(props: { look?: ServerTagValue }) {
  const client = useClient();
  const user = () => client().user;
  const name = () => user()?.displayName ?? user()?.username ?? "";

  const Tag = () => (
    <Show when={props.look}>{(look) => <ServerTag look={look()} inert />}</Show>
  );

  return (
    <Card data-testid="server-tag-live">
      <Label>
        <Trans>Preview</Trans>
      </Label>

      <Profile>
        <Banner
          style={{
            "--tag-colour": props.look?.colour ?? "var(--z-accent)",
          }}
        />
        <ProfileBody>
          <AvatarRing>
            <Avatar
              size={64}
              src={user()?.animatedAvatarURL}
              fallback={name()}
            />
          </AvatarRing>
          <NameLine>
            <bdi dir="auto">{name()}</bdi>
            <Tag />
          </NameLine>
          <Muted dir="ltr">@{user()?.username}</Muted>
        </ProfileBody>
      </Profile>

      <Part>
        <PartLabel>
          <Trans>In chat</Trans>
        </PartLabel>
        <Message>
          <Avatar size={32} src={user()?.animatedAvatarURL} fallback={name()} />
          <div>
            <NameLine>
              <bdi dir="auto">{name()}</bdi>
              <Tag />
            </NameLine>
            <Text>
              <Trans>Hello everyone!</Trans>
            </Text>
          </div>
        </Message>
      </Part>

      <Part>
        <PartLabel>
          <Trans>Members</Trans>
        </PartLabel>
        <MemberRow>
          <Avatar size={24} src={user()?.animatedAvatarURL} fallback={name()} />
          <NameLine>
            <bdi dir="auto">{name()}</bdi>
            <Tag />
          </NameLine>
        </MemberRow>
      </Part>
    </Card>
  );
}

const Card = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    borderRadius: "var(--z-radius-lg, 14px)",
    background: "var(--z-bg-card, var(--z-bg-panel))",
    border: "1px solid var(--z-border-soft)",
    "--team-tag-space": "0px",
  },
});

const Label = styled("span", {
  base: {
    padding: "12px 16px 8px",
    fontSize: "12px",
    fontWeight: 600,
    color: "var(--z-fg-muted)",
  },
});

const Profile = styled("div", {
  base: { display: "flex", flexDirection: "column" },
});

/** The profile banner, tinted with the tag colour */
const Banner = styled("div", {
  base: {
    height: "64px",
    background:
      "linear-gradient(135deg, color-mix(in srgb, var(--tag-colour) 55%, var(--z-bg-input)), color-mix(in srgb, var(--tag-colour) 20%, var(--z-bg-input)))",
    transition: "background 160ms ease",
  },
});

const ProfileBody = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    padding: "0 16px 14px",
  },
});

const AvatarRing = styled("div", {
  base: {
    marginTop: "-32px",
    marginBottom: "6px",
    width: "fit-content",
    borderRadius: "50%",
    border: "4px solid var(--z-bg-card, var(--z-bg-panel))",
    background: "var(--z-bg-card, var(--z-bg-panel))",
  },
});

const NameLine = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "6px",
    minWidth: 0,
    fontSize: "15px",
    fontWeight: 600,
    lineHeight: "20px",
    color: "var(--z-fg-primary)",
    "& bdi": { overflowWrap: "anywhere" },
  },
});

const Muted = styled("span", {
  base: {
    fontSize: "13px",
    color: "var(--z-fg-muted)",
    textAlign: "start",
    unicodeBidi: "plaintext",
  },
});

const Part = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    padding: "12px 16px 14px",
    borderTop: "1px solid var(--z-border-subtle)",
  },
});

const PartLabel = styled("span", {
  base: {
    fontSize: "11px",
    fontWeight: 700,
    letterSpacing: "0.02em",
    textTransform: "uppercase",
    color: "var(--z-fg-muted)",
  },
});

const Message = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "32px minmax(0, 1fr)",
    gap: "10px",
    alignItems: "start",
  },
});

const Text = styled("p", {
  base: {
    margin: 0,
    fontSize: "14px",
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
  },
});

const MemberRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "6px 8px",
    marginInline: "-8px",
    borderRadius: "8px",
    background: "var(--z-bg-hover, transparent)",
    "& > div": { fontSize: "14px" },
  },
});
