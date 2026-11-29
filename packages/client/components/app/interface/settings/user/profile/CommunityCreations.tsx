import { Show, createSignal } from "solid-js";

import { Trans } from "@lingui/solid/macro";
import { useNavigate } from "@solidjs/router";
import { useQuery } from "@tanstack/solid-query";

import { useClient } from "@revolt/client";
import { ProfileSection } from "@revolt/ui/components/features/profiles/ProfileCard";
import {
  ProfileTiles,
  ProfileTilesMore,
} from "@revolt/ui/components/features/profiles/ProfileTiles";
import {
  WornDecoration,
  WornEffect,
  WornFrame,
  WornPlate,
  WornPlateTile,
} from "@revolt/ui/components/features/profiles/WornPreviews";

import { loaded } from "@revolt/common/lib/loaded";
import { type CommunityItem, communityApi, hasOpenPage } from "./communityApi";
import { useCreatorProfile } from "./creatorProfile";

/**
 * "Their creations" on a profile: a row of equal tiles with the design's real
 * image, its name and Free, each leading to its page. See all goes to the
 * creator's page where one is open; a closed page opens the rest here. The
 * profile's `creator` field decides whether this section shows at all.
 */
export default function CommunityCreations(props: {
  userId: string;
  /** Who wears the designs in their pictures: the profile's own person */
  wearer: { name: string; avatar?: string };
  /** The profile's banner, for the small card a frame is drawn round */
  banner?: string;
  /** Called when a link leaves the profile */
  onLeave?: () => void;
}) {
  const navigate = useNavigate();
  const client = useClient();

  const page = useCreatorProfile(() => props.userId);
  const creations = useQuery(() => ({
    queryKey: ["community-creations", props.userId],
    queryFn: () =>
      communityApi.creations(client(), props.userId).catch(() => []),
  }));
  // never `.data`: a pending read suspends the page (common/lib/loaded.ts)
  const items = () => loaded(creations) ?? [];
  const openPage = () => hasOpenPage(page()?.creator);
  const [all, setAll] = createSignal(false);
  const wearer = () => props.wearer;

  function go(path: string) {
    navigate(path);
    props.onLeave?.();
  }

  function more() {
    if (openPage()) go(`/designs/creator/${props.userId}`);
    else setAll(!all());
  }

  /**
   * The design drawn as it looks when worn, by the person whose profile
   * this is: a frame round a small copy of their card, a decoration on their
   * avatar, a plate behind their name, an effect over their card. The same
   * drawings as Wearing: a frame's or decoration's bare image showed its
   * pieces scattered, or spilled out of its tile (owner, 2026-11-29).
   */
  const picture = (item: CommunityItem) => {
    const ref = `c:${item._id}`;
    const file = item.file._id;
    switch (item.kind) {
      case "Decoration":
        return (
          <WornDecoration
            look={{ decoration: ref, decoration_file: file }}
            wearer={wearer()}
          />
        );
      case "Frame":
        return (
          <WornFrame
            look={{ profile_frame: ref, profile_frame_file: file }}
            wearer={wearer()}
            banner={props.banner}
          />
        );
      case "Effect":
        return <WornEffect look={{ effect: ref, effect_file: file }} />;
      default: // Nameplate
        return (
          <WornPlate
            look={{ nameplate: ref, nameplate_file: file }}
            wearer={wearer()}
          />
        );
    }
  };

  const tiles = () =>
    items().map((item) => ({
      key: item._id,
      name: item.name,
      note: <Trans>Free</Trans>,
      onPress: () => go(`/designs/${item._id}`),
      // a plate is as wide as a name: it takes the whole row, as in Wearing
      wide: item.kind === "Nameplate",
      squarePicture:
        item.kind === "Nameplate" ? (
          <WornPlateTile
            look={{ nameplate: `c:${item._id}`, nameplate_file: item.file._id }}
          />
        ) : undefined,
      picture: picture(item),
    }));

  return (
    <Show when={items().length}>
      <ProfileSection
        title={<Trans>Their creations</Trans>}
        action={
          <ProfileTilesMore
            count={items().length}
            open={all()}
            leaves={openPage()}
            onPress={more}
          />
        }
      >
        <ProfileTiles tiles={tiles()} all={all()} />
      </ProfileSection>
    </Show>
  );
}
