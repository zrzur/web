import { Show, createResource, createUniqueId } from "solid-js";

/** Which of Zrzur's drawn feathers: white, gold (server Feathers) or crimson (Plus) */
export type DrawnFeatherTone = "white" | "gold" | "crimson";

const ART: Record<DrawnFeatherTone, string> = {
  white: "plus_6m",
  gold: "plus_24m",
  crimson: "plus",
};

// the badge art is one shared, lazily loaded file
let artFile: Promise<Readonly<Record<string, string>>> | undefined;
const loadArt = () =>
  (artFile ??=
    import("@revolt/ui/components/features/profiles/badges/badgeArt").then(
      (module) => module.BADGE_ART,
    ));

/**
 * Zrzur's own illustrated feather, the one drawn for the Plus badges, at
 * any size. Decorative: always hidden from screen readers.
 */
export function DrawnFeather(props: {
  tone?: DrawnFeatherTone;
  /** a Plus badge drawing by name instead (plus, plus_3m … plus_36m) */
  art?: string;
  size: number;
  /** Fit the feather itself to the box (the badge art leaves room around it) */
  crop?: boolean;
}) {
  const id = `zf${createUniqueId().replace(/[^A-Za-z0-9_-]/g, "")}`;
  const [art] = createResource(loadArt);
  const body = () => art()?.[props.art ?? ART[props.tone ?? "white"]];
  return (
    <svg
      width={props.size}
      height={props.size}
      viewBox={props.crop ? "7 5 35 35" : "0 0 48 48"}
      aria-hidden="true"
      data-drawn-feather={props.tone ?? "white"}
      style={{ overflow: "visible", "flex-shrink": 0 }}
    >
      <Show when={body()}>
        {/* eslint-disable-next-line solid/no-innerhtml -- static badge art, no user input */}
        <g innerHTML={body()!.replaceAll("{{ID}}", id)} />
      </Show>
    </svg>
  );
}
