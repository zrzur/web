/** Small pieces every screen of the activities shares */
import { type JSX, For, Match, Show, Switch, createSignal } from "solid-js";

import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { Avatar } from "@revolt/ui/components/design/Avatar";
import { Initials } from "@revolt/ui/components/utils";
import { floating } from "@revolt/ui/directives";
import { type IconName, Icon } from "@revolt/ui/icons/Icon";

import type { ActivityKind, FileRef, RoomActivity } from "./types";
import { nameOf } from "./words";

void floating;

export const kindIcon = (kind: ActivityKind): IconName =>
  kind === "watch" ? "play" : kind === "draw" ? "paint-brush" : "activities";

/** The address of a picture on the file server, and only there */
export function useFile() {
  const client = useClient();
  return (file: FileRef | null | undefined, original = false) => {
    const autumn = client()?.configuration?.features.autumn;
    if (!file || !autumn?.enabled || !/^[\w-]+$/.test(file._id))
      return undefined;
    const tag = /^[\w-]+$/.test(file.tag ?? "") ? file.tag : "icons";
    return `${autumn.url.replace(/\/$/, "")}/${tag}/${file._id}${original ? "/original" : ""}`;
  };
}

/** The developer chose a colour: only a plain one is used */
export const plainColour = (c: string | null | undefined) =>
  c && /^#[0-9a-f]{6}$/i.test(c) ? c : undefined;

/** The sign of an activity: its own picture, or our drawing */
export function ActivitySign(props: {
  kind: ActivityKind;
  name: string;
  icon?: FileRef | null;
  size: number;
}) {
  const file = useFile();
  const [broken, setBroken] = createSignal(false);
  const src = () => (broken() ? undefined : file(props.icon));
  return (
    <Switch>
      <Match when={props.kind !== "app"}>
        <Plain style={{ width: `${props.size}px`, height: `${props.size}px` }}>
          <Icon
            name={kindIcon(props.kind)}
            size={Math.min(props.size, 28)}
            aria-hidden="true"
          />
        </Plain>
      </Match>
      <Match when={true}>
        <Face
          style={{
            width: `${props.size}px`,
            height: `${props.size}px`,
            "font-size": `${Math.round(props.size * 0.4)}px`,
            "border-radius": `${Math.round(props.size * 0.25)}px`,
          }}
          aria-hidden="true"
        >
          <Show
            when={src()}
            fallback={<Initials input={props.name} maxLength={2} />}
          >
            <img src={src()} alt="" onError={() => setBroken(true)} />
          </Show>
        </Face>
      </Match>
    </Switch>
  );
}

export const signOf = (a: RoomActivity) => ({
  kind: a.kind,
  name: nameOf(a),
  icon: a.app?.icon,
});

/** Who is in it: five faces, then how many more */
export function Faces(props: { people: string[]; server?: string }) {
  const client = useClient();
  const names = (id: string) => {
    const member = props.server
      ? client().serverMembers.getByKey({ server: props.server, user: id })
      : undefined;
    const user = client().users.get(id);
    return {
      name: member?.displayName ?? user?.displayName ?? "",
      src: member?.avatarURL ?? user?.avatarURL,
    };
  };
  const all = () => props.people.map((id) => names(id));
  return (
    <Row
      data-activity-people={props.people.length}
      title={all()
        .map((p) => p.name)
        .filter(Boolean)
        .join(", ")}
    >
      <For each={all().slice(0, 5)}>
        {(p) => <Avatar size={24} src={p.src} fallback={p.name} />}
      </For>
      <Show when={props.people.length > 5}>
        <More>+{props.people.length - 5}</More>
      </Show>
    </Row>
  );
}

/** A plain icon button; the icon stands on nothing */
export function SmallButton(props: {
  icon: IconName;
  label: string;
  onPress: () => void;
  pressed?: boolean;
  disabled?: boolean;
  size?: number;
  "data-activity"?: string;
}) {
  return (
    <Press
      type="button"
      aria-label={props.label}
      aria-pressed={props.pressed}
      disabled={props.disabled}
      data-activity={props["data-activity"]}
      onClick={(e) => {
        e.stopPropagation();
        props.onPress();
      }}
      use:floating={{ tooltip: { placement: "top", content: props.label } }}
    >
      <Icon name={props.icon} size={props.size ?? 20} />
    </Press>
  );
}

/** Orange dot and a word: a version only its testers see */
export function TestMark(props: { children: JSX.Element }) {
  return (
    <Test>
      <i aria-hidden="true" />
      {props.children}
    </Test>
  );
}

/** A cover in 16:9; without one the colour or the surface, and the sign */
export function Cover(props: {
  kind: ActivityKind;
  name: string;
  file?: FileRef | null;
  icon?: FileRef | null;
  colour?: string | null;
}) {
  const file = useFile();
  const [broken, setBroken] = createSignal(false);
  const src = () => (broken() ? undefined : file(props.file));
  return (
    <Picture
      style={{ background: src() ? undefined : plainColour(props.colour) }}
    >
      <Show
        when={src()}
        fallback={
          <ActivitySign
            kind={props.kind}
            name={props.name}
            icon={props.icon}
            size={44}
          />
        }
      >
        <img
          src={src()}
          alt=""
          loading="lazy"
          onError={() => setBroken(true)}
        />
      </Show>
    </Picture>
  );
}

const Plain = styled("span", {
  base: {
    flexShrink: 0,
    display: "grid",
    placeItems: "center",
    color: "var(--z-fg-primary)",
    "--z-icon-color": "currentColor",
  },
});
const Face = styled("span", {
  base: {
    flexShrink: 0,
    display: "grid",
    placeItems: "center",
    overflow: "hidden",
    background: "var(--z-bg-floating)",
    color: "var(--z-fg-primary)",
    fontWeight: 600,
    "& img": { width: "100%", height: "100%", objectFit: "cover" },
  },
});
const Row = styled("div", {
  base: { flexShrink: 0, display: "flex", alignItems: "center", gap: "4px" },
});
const More = styled("span", {
  base: {
    fontSize: "13px",
    fontVariantNumeric: "tabular-nums",
    color: "var(--z-fg-secondary)",
  },
});
const Press = styled("button", {
  base: {
    flexShrink: 0,
    display: "grid",
    placeItems: "center",
    width: "36px",
    height: "36px",
    padding: 0,
    border: "none",
    borderRadius: "10px",
    background: "transparent",
    "--z-icon-color": "var(--z-icon-neutral)",
    cursor: "pointer",
    transition: "transform .1s ease",
    _hover: { "--z-icon-color": "var(--z-fg-primary)" },
    _active: { transform: "scale(0.94)" },
    _disabled: { opacity: 0.4, cursor: "default" },
    _focusVisible: { outline: "2px solid var(--z-focus)" },
    "&[aria-pressed='true']": { "--z-icon-color": "var(--z-accent)" },
    _phone: { width: "44px", height: "44px" },
    _motionReduce: { transition: "none" },
  },
});
const Test = styled("span", {
  base: {
    flexShrink: 0,
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    fontSize: "13px",
    color: "var(--z-fg-secondary)",
    "& i": {
      width: "8px",
      height: "8px",
      borderRadius: "50%",
      background: "var(--z-warning)",
    },
  },
});
const Picture = styled("div", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "100%",
    aspectRatio: "16 / 9",
    overflow: "hidden",
    borderRadius: "8px",
    background: "var(--z-bg-floating)",
    "& img": { width: "100%", height: "100%", objectFit: "cover" },
  },
});

/** One line that is cut at its end; its own words keep their order */
export const Line = styled("span", {
  base: {
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  variants: {
    look: {
      name: { fontWeight: 600, color: "var(--z-fg-primary)" },
      quiet: { fontSize: "13px", color: "var(--z-fg-secondary)" },
    },
  },
});
