import {
  type Accessor,
  For,
  JSX,
  Show,
  createMemo,
  createSignal,
  useContext,
} from "solid-js";

import { Trans } from "@lingui/solid/macro";
import { cva } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { itemBox } from "./ProfileCard";
import {
  ProfileWidthContext,
  narrowProfile,
  useProfileSize,
  useTilesShown,
} from "./profileSize";

export type ProfileTile = {
  key: string;
  name: string;
  /** The muted line under the name */
  note: JSX.Element;
  picture: JSX.Element;
  onPress: () => void;
  /**
   * A wide design (a nameplate): a row of its own at the full width, above
   * the square ones, so it is seen at its real shape (once all are shown)
   */
  wide?: boolean;
  /** A wide design drawn in a square tile, among the first few */
  squarePicture?: JSX.Element;
};

/**
 * Equal tiles side by side: the real picture on top, the name, a muted line.
 * Their creations and Wearing both draw through this, on the card and the
 * full profile, so the two can never differ. Wide tiles come first, one
 * under the other at the full width; the square ones share a row after them
 * (`useTilesShown` of them before Show more).
 */
/**
 * The same tile objects for the same keys, each with its newest data: new
 * data for a tile updates it in place, a list built again from new objects
 * (a design's details arriving, the profile loading) no longer draws every
 * tile again (owner, 2026-11-28: the Designs page "refreshed" on entry)
 */
export function keyedTiles(list: () => ProfileTile[]) {
  type Entry = {
    /** the same function every time, so <For> keeps the tile */
    tile: Accessor<ProfileTile> & { latest: () => ProfileTile };
    get: Accessor<ProfileTile>;
    set: (next: ProfileTile) => void;
    /** the newest data, for the press, without drawing again */
    latest: ProfileTile;
  };
  const known = new Map<string, Entry>();
  return createMemo(() => {
    const seen = new Set<string>();
    const out: Accessor<ProfileTile>[] = [];
    for (const item of list()) {
      seen.add(item.key);
      let entry = known.get(item.key);
      if (!entry) {
        const [get, set] = createSignal(item, { equals: false });
        const made: Entry = {
          tile: Object.assign(() => get(), { latest: () => made.latest }),
          get,
          set: (next) => set(() => next),
          latest: item,
        };
        entry = made;
        known.set(item.key, entry);
      } else {
        // a tile is the same design under the same key: its picture is
        // drawn again only when what it shows changed (a new name), never
        // because the list around it was built again
        if (entry.latest.name !== item.name) entry.set(item);
        entry.latest = item;
      }
      out.push(entry.tile);
    }
    for (const key of [...known.keys()]) if (!seen.has(key)) known.delete(key);
    return out;
  });
}

export function ProfileTiles(props: { tiles: ProfileTile[]; all?: boolean }) {
  const perRow = useTilesShown();
  const size = useProfileSize();
  const width = useContext(ProfileWidthContext);
  const wide = keyedTiles(() => props.tiles.filter((tile) => tile.wide));
  const square = keyedTiles(() => props.tiles.filter((tile) => !tile.wide));
  const tile = (item: Accessor<ProfileTile>, isWide?: boolean) => (
    <button
      class={itemBox({ tile: true, press: true })}
      type="button"
      title={item().name}
      data-wide={isWide || undefined}
      onClick={() =>
        (
          (item as { latest?: () => ProfileTile }).latest?.() ?? item()
        ).onPress()
      }
    >
      <Show when={isWide} fallback={<Picture>{item().picture}</Picture>}>
        {item().picture}
      </Show>
      <span class={caption({ wide: isWide })}>
        <bdi>{item().name}</bdi>
        <span>{item().note}</span>
      </span>
    </button>
  );
  // before Show more: one row of equal square tiles, whatever kind, a
  // nameplate too (owner, 2026-11-29: "only 3, all this size")
  const first = keyedTiles(() =>
    props.tiles.slice(0, perRow()).map((item) =>
      item.wide
        ? {
            ...item,
            wide: false,
            picture: item.squarePicture ?? item.picture,
          }
        : item,
    ),
  );
  const grid = (items: () => Accessor<ProfileTile>[]) => (
    <Grid
      style={{ "--tiles": perRow() }}
      data-narrow={narrowProfile(size(), width()) || undefined}
    >
      <For each={items()}>{(item) => tile(item)}</For>
    </Grid>
  );
  return (
    <Tiles>
      <Show when={props.all} fallback={grid(first)}>
        <For each={wide()}>{(item) => tile(item, true)}</For>
        <Show when={square().length}>{grid(square)}</Show>
      </Show>
    </Tiles>
  );
}

/** Whether a profile's tiles leave any out until Show more: one row shows */
export const tilesLeftOut = (count: number, perRow: number) => count > perRow;

/**
 * Show more on the title line, then Show less. Only when something is left
 * out: more tiles than a row.
 */
export function ProfileTilesMore(props: {
  count: number;
  open: boolean;
  /** It leads to a page of its own, so it says See all */
  leaves?: boolean;
  onPress: () => void;
}) {
  const perRow = useTilesShown();
  return (
    <Show when={tilesLeftOut(props.count, perRow())}>
      <More
        type="button"
        aria-expanded={props.leaves ? undefined : props.open}
        onClick={props.onPress}
      >
        <Show when={!props.leaves} fallback={<Trans>See all</Trans>}>
          <Show when={props.open} fallback={<Trans>Show more</Trans>}>
            <Trans>Show less</Trans>
          </Show>
        </Show>
      </More>
    </Show>
  );
}

/** A nameplate in a tile: the whole plate at its real shape, never cropped */
export const TilePlate = styled("div", {
  base: {
    position: "relative",
    width: "100%",
    height: "100%",
    borderRadius: "var(--z-radius-sm, 6px)",
  },
});

const More = styled("button", {
  base: {
    flexShrink: 0,
    minHeight: "24px",
    padding: 0,
    border: "none",
    background: "none",
    font: "inherit",
    fontSize: "12px",
    lineHeight: "16px",
    fontWeight: 600,
    color: "var(--profile-accent, var(--z-accent-text, var(--z-accent)))",
    cursor: "pointer",
    _hover: { textDecoration: "underline" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
      borderRadius: "4px",
    },
    _phone: { minHeight: "44px" },
  },
});

const Tiles = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    minWidth: 0,
  },
});

const Grid = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(var(--tiles, 3), minmax(0, 1fr))",
    gap: "8px",
    // narrow tiles keep their text room: 8 px at the sides, not 12
    "&[data-narrow] > button": { paddingInline: "8px" },
  },
});

const Picture = styled("span", {
  base: {
    display: "grid",
    // one cell exactly the box's size: an auto row grew to a square image's
    // own height, and the picture spilled onto the name below
    gridTemplate: "minmax(0, 1fr) / minmax(0, 1fr)",
    placeItems: "center",
    width: "100%",
    height: "48px",
    "& img": {
      width: "100%",
      height: "100%",
      minHeight: 0,
      objectFit: "contain",
    },
    // a design drawn as it really looks (WornPreviews) takes its own square
    "&:has(> [data-worn])": { height: "auto" },
  },
});

const caption = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    width: "100%",
    minWidth: 0,
    flex: 1,
    justifyContent: "space-between",
    gap: "4px",
    fontSize: "12px",
    lineHeight: "16px",
    textAlign: "center",
    "& bdi": {
      display: "block",
      maxWidth: "100%",
      // one line, cut at its end: a name never breaks inside a word
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      fontWeight: 600,
      color: "var(--profile-ink, var(--z-fg-primary))",
    },
    // the muted line stays on one line, inside the tile's padding
    "& > span": {
      maxWidth: "100%",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      color: "var(--profile-ink-2, var(--z-fg-muted))",
    },
    // a narrow profile or card (framed on a phone): the tiles are narrower, so
    // a name and its line take up to two lines, broken between words only
    "[data-narrow] &": {
      "& bdi, & > span": {
        lineClamp: 2,
        whiteSpace: "normal",
        overflowWrap: "normal",
        wordBreak: "normal",
      },
    },
  },
  variants: {
    // under a wide design: the name at the start, its kind at the end
    wide: {
      true: {
        flexDirection: "row",
        alignItems: "baseline",
        gap: "8px",
        textAlign: "start",
        "& > span": { flexShrink: 0 },
      },
    },
  },
});
