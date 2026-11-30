import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  on,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { type CommunityItem } from "@revolt/app/interface/settings/user/profile/communityApi";
import { useNameFontLabel } from "@revolt/app/interface/settings/user/profile/styleLabels";
import { Icon } from "@revolt/ui/icons/Icon";

import { FlockStage } from "./FlockStage";
import { useVibeText } from "./Looks";
import {
  Wall,
  WallEmpty,
  WallHolders,
  useCommunity,
  useGalleryTiles,
} from "./Wall";
import type { WallFilter } from "./gallery";

/** names of the name fonts */
export const useFontLabel = useNameFontLabel;

/**
 * The gallery: one sky, one wall. There is no separate fitting room: every
 * design on every page tries on with a tap, and it lands on you in the dock.
 * With a filter or a search the sky steps aside and the wall comes first.
 */
export function DesignsHome(props: {
  filter: WallFilter;
  onFilter: (filter: WallFilter) => void;
  query: string;
  onQuery: (value: string) => void;
  version: number;
  onOpen: (item: CommunityItem) => void;
  onDesign: (slug: string) => void;
  /** the frame guide; only while creators' frames are open */
}) {
  const { t } = useLingui();
  const vibeText = useVibeText();

  const [mood, setMood] = createSignal<string>();
  // the most worn first; no sort to pick (owner, 2026-11-30: the two
  // buttons were not needed)
  const sort = () => "popular" as const;
  // designs joining, changing and leaving arrive live: no asking again
  const community = useCommunity(() => ({
    query: props.query,
    sort: sort(),
  }));
  // every kind opened keeps its wall, hidden while another is shown: a
  // kind seen before comes back as it was, its tiles and pictures already
  // there, never built again (owner, 2026-11-30: "it refreshes every time")
  const [visited, setVisited] = createSignal<WallFilter[]>([props.filter]);
  createEffect(
    on(
      () => props.filter,
      (filter) =>
        setVisited((list) =>
          list.includes(filter) ? list : [...list, filter],
        ),
    ),
  );
  // the wall waits for the first page from the server (its shapes show
  // meanwhile): drawn from the looks first, it was drawn a second time,
  // reshuffled, when the community's arrived
  const firstPage = createMemo<boolean>(
    (seen) => seen || !community.loading(),
    false,
  );
  // the sky steps aside for a search only: a kind keeps it, and the page
  // stays where it is (it jumped up by the sky's height on every kind)
  const quiet = () => !props.query.trim();

  const kinds = (): { id: WallFilter; label: string }[] => [
    { id: "all", label: t`Everything` },
    { id: "decorations", label: t`Decorations` },
    { id: "nameplates", label: t`Nameplates` },
    { id: "effects", label: t`Effects` },
    { id: "frames", label: t`Frames` },
    { id: "colours", label: t`Colours` },
    { id: "name", label: t`Name` },
  ];

  return (
    <>
      <Show
        when={quiet()}
        fallback={
          <Hidden>
            <Trans>Designs</Trans>
          </Hidden>
        }
      >
        <FlockStage
          lit={Object.keys(community.creators()).length + 1}
          title={<Trans>Pick a bird. Wear its colours.</Trans>}
          text={
            <Trans>
              Every bird in this flock is a design for your Zrzur profile. Tap
              one and it lands on you.
            </Trans>
          }
        />
      </Show>

      <Layout>
        <div>
          {/* where the gallery starts: "Your look" beside it starts here too */}
          <Kinds aria-label={t`Kinds of designs`} data-designs-start>
            <For each={kinds()}>
              {(kind) => (
                <button
                  type="button"
                  aria-current={
                    props.filter === kind.id && !mood() ? "true" : undefined
                  }
                  onClick={() => {
                    setMood(undefined);
                    props.onFilter(kind.id);
                  }}
                >
                  {kind.label}
                </button>
              )}
            </For>
            <Show when={mood()}>
              {(current) => (
                <button
                  type="button"
                  aria-current="true"
                  aria-label={t`Remove filter ${vibeText(current())}`}
                  onClick={() => setMood(undefined)}
                >
                  {vibeText(current())}
                  <Icon name="x" size={16} />
                </button>
              )}
            </Show>
          </Kinds>

          <For each={visited()}>
            {(filter) => (
              <KindWall
                filter={filter}
                shown={filter === props.filter}
                mood={mood}
                query={props.query}
                community={community}
                firstPage={firstPage()}
                onOpen={props.onOpen}
                onDesign={props.onDesign}
                onClear={() => {
                  props.onQuery("");
                  setMood(undefined);
                  props.onFilter("all");
                }}
                onMood={(next) => {
                  setMood(next);
                  props.onFilter("all");
                }}
              />
            )}
          </For>
        </div>
      </Layout>
    </>
  );
}

/** One kind's wall, kept while another kind is shown */
function KindWall(props: {
  filter: WallFilter;
  shown: boolean;
  mood: () => string | undefined;
  query: string;
  community: ReturnType<typeof useCommunity>;
  firstPage: boolean;
  onOpen: (item: CommunityItem) => void;
  onDesign: (slug: string) => void;
  onClear: () => void;
  onMood: (mood: string) => void;
}) {
  const tiles = useGalleryTiles({
    filter: () => props.filter,
    mood: props.mood,
    query: () => props.query,
    community: props.community,
  });
  return (
    <div style={{ display: props.shown ? "contents" : "none" }}>
      <Show
        when={props.firstPage && tiles().length}
        fallback={
          <Show when={!props.community.loading()} fallback={<WallHolders />}>
            <WallEmpty
              failed={props.community.failed()}
              waiting={
                CREATORS_ONLY.includes(props.filter) && !props.query.trim()
              }
              onRetry={props.community.retry}
              onClear={props.onClear}
            />
          </Show>
        }
      >
        <Wall
          tiles={tiles()}
          more={props.community.more()}
          loading={props.community.loading()}
          onMore={props.community.next}
          onOpen={props.onOpen}
          onDesign={props.onDesign}
          onMood={props.onMood}
        />
      </Show>
    </div>
  );
}

/**
 * The kinds that only creators make: with nothing published, their wall says
 * the first one could be yours
 */
const CREATORS_ONLY: readonly WallFilter[] = [
  "community",
  "decorations",
  "nameplates",
  "effects",
  "frames",
];

const Hidden = styled("h1", {
  base: {
    position: "absolute",
    width: "1px",
    height: "1px",
    overflow: "hidden",
    clipPath: "inset(50%)",
  },
});

/** the wall and, on wide screens, the column beside it */
const Layout = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: "24px",
    alignItems: "start",
    "& > div:first-child": {
      display: "flex",
      flexDirection: "column",
      gap: "8px",
      minWidth: 0,
    },
  },
});

/** the kinds as big words: the current one lit, the rest in the dark */
/**
 * Every kind at a glance: words on the page itself, no boxes round them
 * (owner, 2026-11-30: they were nicer on one level), wrapping onto a second
 * line where the row is short, so none is ever out of sight past its end.
 */
const Kinds = styled("nav", {
  base: {
    position: "sticky",
    // under the page's top bar while that one stays at the top (Stage.tsx)
    top: "64px",
    // below 900 px the top bar scrolls away with the page (Stage.tsx): the
    // kinds kept 64 px from the top, and the designs showed through the
    // gap above them (owner, 2026-11-29)
    "@media (max-width: 899px)": { top: 0 },
    zIndex: 3,
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "0 24px",
    minWidth: 0,
    marginBlock: "8px 0",
    paddingBlock: "4px",
    background: "var(--z-designs-page)",
    "& > button": {
      position: "relative",
      flexShrink: 0,
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      minHeight: "44px",
      padding: 0,
      border: "none",
      background: "none",
      color: "var(--z-fg-muted)",
      font: "inherit",
      fontSize: "20px",
      lineHeight: "28px",
      fontWeight: 700,
      whiteSpace: "nowrap",
      cursor: "pointer",
      "--z-icon-color": "currentColor",
      transition: "color 120ms cubic-bezier(0.2, 0, 0, 1)",
      _hover: { color: "var(--z-fg-primary)" },
      _focusVisible: {
        outline: "2px solid var(--z-focus)",
        outlineOffset: "2px",
        borderRadius: "6px",
      },
      // the kind shown: bright, with a short mark under it
      "&[aria-current]::after": {
        content: '""',
        position: "absolute",
        insetInline: 0,
        bottom: "4px",
        height: "3px",
        borderRadius: "999px",
        background: "var(--z-designs-pink)",
      },
      // a short word ("All") still gets a 44 px target, as on Discover
      _phone: {
        fontSize: "17px",
        lineHeight: "24px",
        minWidth: "44px",
        justifyContent: "center",
      },
    },
    "& > button[aria-current]": { color: "var(--z-fg-primary)" },
    // a phone: the words may take two lines, too much to keep over the
    // designs; they scroll away with the page
    _phone: {
      position: "relative",
      top: 0,
      gap: "0 16px",
    },
  },
});
