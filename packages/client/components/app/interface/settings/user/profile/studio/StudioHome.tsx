import {
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createMemo,
  createResource,
  createSignal,
  on,
  onCleanup,
} from "solid-js";

import { useClient } from "@revolt/client";

import { Plural, Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { Button, Checkbox, Dialog } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { useDate } from "../CommunityParts";
import { CreatorPublicName } from "../CreatorPublicName";
import {
  type CommunityItem,
  type CommunityKind,
  type CommunityPermissions,
  type DesignFileLimits,
  communityApi,
  designLimits,
  kindOf,
} from "../communityApi";
import {
  type TemplateWords,
  downloadTemplate,
  templatePicture,
} from "../studioTemplates";

import { FRAME_MAX_FRAMES } from "./frameCheck";
import { downloadFrameKit } from "./frameKit";
import {
  Actions,
  Callout,
  Crumbs,
  Page,
  PageHead,
  SpecList,
  StatusMark,
  Thumb,
  useStudioWords,
} from "./parts";
import {
  type StudioFilter,
  STUDIO_FILTERS,
  STUDIO_SPECS,
  actionsOf,
  needsAttention,
  reviewNote,
  shownStatus,
  studioCounts,
  studioList,
} from "./studioModel";

/** Largest number of designs a creator keeps (`max_items_per_creator`) */
export const STUDIO_MAX_ITEMS = 50;

const KINDS: CommunityKind[] = [
  "decorations",
  "nameplates",
  "effects",
  "frames",
];

/**
 * The studio's first page: what the creator has, by state, with whatever
 * waits for them on top and one way to start a new design.
 */
export function StudioHome(props: {
  items: CommunityItem[];
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  perms: CommunityPermissions;
  /** suspended or revoked: look, download, change nothing */
  readOnly: boolean;
  /** this server takes effects */
  effects: boolean;
  /** this server takes profile frames */
  frames?: boolean;
  /** open the guide to designing a profile frame */
  onFrameGuide?: () => void;
  avatar?: string;
  name: string;
  dialog?: boolean;
  onLeave: () => void;
  onNew: () => void;
  /** upload a ZIP of ready designs */
  onPack?: () => void;
  /** the latest answer about limits (today's count changes as one works) */
  limits?: CommunityPermissions;
  onOpen: (item: CommunityItem) => void;
  onEdit: (item: CommunityItem) => void;
  /** set by the shell so "/" style shortcuts can reach the search box */
  searchRef?: (input: HTMLInputElement) => void;
  /** designs deleted for good from the list (by their ids) */
  onRemoved?: (ids: string[]) => void;
}) {
  const { t, i18n } = useLingui();
  const words = useStudioWords();
  const date = useDate();
  const number = (value: number) =>
    new Intl.NumberFormat(i18n().locale).format(value);

  const [filter, setFilter] = createSignal<StudioFilter>("all");
  const [kind, setKind] = createSignal<CommunityKind | "all">("all");
  const [query, setQuery] = createSignal("");
  const [specs, setSpecs] = createSignal(false);
  const client = useClient();

  // many at once: picked in the list, deleted for good together
  const [picked, setPicked] = createSignal<ReadonlySet<string>>(new Set());
  const [asking, setAsking] = createSignal(false);
  const [removing, setRemoving] = createSignal<{
    done: number;
    total: number;
  }>();
  const [failed, setFailed] = createSignal(0);
  const isPicked = (id: string) => picked().has(id);
  const pick = (id: string, on: boolean) =>
    setPicked((now) => {
      const next = new Set(now);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  /** what can be deleted: everything but a design taken down by staff */
  const deletable = (item: CommunityItem) =>
    actionsOf(item, props.readOnly).remove;
  const shownDeletable = () => list().filter(deletable);
  const allShownPicked = () =>
    shownDeletable().length > 0 &&
    shownDeletable().every((item) => isPicked(item._id));
  const someShownPicked = () =>
    shownDeletable().some((item) => isPicked(item._id));
  const pickShown = (on: boolean) =>
    setPicked((now) => {
      const next = new Set(now);
      for (const item of shownDeletable())
        if (on) next.add(item._id);
        else next.delete(item._id);
      return next;
    });
  /** the picked designs still in the list */
  const pickedItems = () =>
    props.items.filter((item) => isPicked(item._id) && deletable(item));
  const pickedWorn = () =>
    pickedItems().reduce(
      (sum, item) =>
        sum + (item.status === "Published" ? (item.popularity ?? 0) : 0),
      0,
    );

  /**
   * Delete for good, a few at a time. A design out in Designs is withdrawn
   * first when the server asks for that, then deleted (owner, 2026-11-30:
   * delete everything at once, published designs too).
   */
  async function removePicked() {
    const items = pickedItems();
    if (!items.length || removing()) return;
    setFailed(0);
    setRemoving({ done: 0, total: items.length });
    const gone: string[] = [];
    let next = 0;
    const one = async () => {
      for (let at = next++; at < items.length; at = next++) {
        const item = items[at];
        try {
          await communityApi.remove(client(), item._id).catch(async (error) => {
            // out in Designs: withdrawn, then deleted
            if (item.status === "Archived") throw error;
            await communityApi.archive(client(), item._id);
            await communityApi.remove(client(), item._id);
          });
          gone.push(item._id);
        } catch {
          setFailed((count) => count + 1);
        } finally {
          setRemoving((now) => now && { ...now, done: now.done + 1 });
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(3, items.length) }, one));
    setPicked((now) => {
      const left = new Set(now);
      gone.forEach((id) => left.delete(id));
      return left;
    });
    setRemoving(undefined);
    if (gone.length) props.onRemoved?.(gone);
    if (!failed()) setAsking(false);
  }

  const counts = createMemo(() => studioCounts(props.items));
  const limits = () => props.limits ?? props.perms;
  const list = createMemo(() =>
    studioList(props.items, filter(), kind(), query()),
  );
  // a page at a time: a creator with hundreds of designs sees the first
  // ones at once, the rest with Show more (owner, 2026-11-30)
  const [shownCount, setShownCount] = createSignal(STUDIO_PAGE);
  // another tab, type or search starts again at one page
  createEffect(
    on([filter, kind, query], () => setShownCount(STUDIO_PAGE), {
      defer: true,
    }),
  );
  const shownList = createMemo(() => list().slice(0, shownCount()));
  const attention = createMemo(() => needsAttention(props.items));
  const wornBy = () =>
    props.items.reduce(
      (sum, item) =>
        sum + (item.status === "Published" ? (item.popularity ?? 0) : 0),
      0,
    );
  const kept = () => counts().all - counts().withdrawn;
  const kinds = () =>
    KINDS.filter(
      (entry) =>
        (entry !== "effects" || props.effects) &&
        (entry !== "frames" || props.frames),
    );

  const filterLabel = (id: StudioFilter) =>
    ({
      all: t`All`,
      drafts: t`Drafts`,
      review: t`In review`,
      attention: t`Needs you`,
      published: t`Published`,
      withdrawn: t`Withdrawn`,
    })[id];

  // words printed on the template images, in the person's language
  const guide = (): TemplateWords => ({
    avatar: t`Avatar`,
    keepClear: t`Avatar (keep clear)`,
    around: t`Draw around the circle`,
    name: t`Name`,
    cropped: t`Cropped`,
    fullFromHere: t`Fully seen from here`,
    mirrored: t`Right-to-left languages show it mirrored`,
    effectText: t`Keep this readable: leave it mostly transparent`,
    effectRules: t`One play, no flashing`,
    effectCut: t`A shorter profile shows less here`,
    effectMirror: t`Avatar right to left`,
  });
  const direction = () =>
    document.documentElement.dir === "rtl" ? "rtl" : ("ltr" as const);

  return (
    <Page data-dialog={props.dialog ? "" : undefined} data-testid="studio-home">
      <Show when={!props.dialog}>
        <Crumbs aria-label={t`You are here`}>
          <button type="button" onClick={() => props.onLeave()}>
            <Trans>Designs</Trans>
          </button>
          <span aria-hidden="true">/</span>
          <b>
            <Trans>Creator Studio</Trans>
          </b>
        </Crumbs>
      </Show>

      <PageHead>
        <div>
          <h1>
            <Trans>Creator Studio</Trans>
          </h1>
        </div>
        <Actions>
          <Button variant="tonal" onPress={() => setSpecs(true)}>
            <Icon name="download-simple" size={16} />
            <Trans>Specs and templates</Trans>
          </Button>
          <Show when={!props.readOnly && props.onPack}>
            <Button
              variant="tonal"
              data-testid="studio-pack"
              onPress={() => props.onPack?.()}
            >
              <Icon name="archive" size={16} />
              <Trans>Upload pack</Trans>
            </Button>
          </Show>
          <Show when={!props.readOnly}>
            <Button
              variant="filled"
              data-testid="studio-new"
              onPress={() => props.onNew()}
            >
              <Icon name="plus" size={16} />
              <Trans>New design</Trans>
            </Button>
          </Show>
        </Actions>
      </PageHead>

      <Stats data-testid="studio-stats">
        <div>
          <strong>{number(counts().published)}</strong>
          <span>
            <Trans>Published</Trans>
          </span>
        </div>
        <div>
          <strong>{number(counts().drafts)}</strong>
          <span>
            <Trans>Drafts</Trans>
          </span>
        </div>
        <div>
          <strong>{number(wornBy())}</strong>
          <span>
            <Trans>Worn by</Trans>
          </span>
        </div>
        <Show
          when={!limits()?.unlimited_designs}
          fallback={
            <div data-testid="studio-limit">
              <strong>∞</strong>
              <span>
                <Trans>No limits</Trans>
              </span>
            </div>
          }
        >
          <div data-testid="studio-limit">
            <strong dir="ltr">
              {number(kept())} /{" "}
              {number(limits()?.max_designs ?? STUDIO_MAX_ITEMS)}
            </strong>
            <span>
              <Trans>Of your design limit</Trans>
            </span>
          </div>
          <Show when={limits()?.max_designs_per_day}>
            {(perDay) => (
              <div data-testid="studio-today">
                <strong dir="ltr">
                  {number(limits()?.designs_today ?? 0)} / {number(perDay())}
                </strong>
                <span>
                  <Trans>Made today</Trans>
                </span>
              </div>
            )}
          </Show>
        </Show>
      </Stats>

      <For each={attention().slice(0, 3)}>
        {(item) => (
          <Callout
            tone={
              shownStatus(item) === "ChangesRequested" ? "warning" : "error"
            }
            testid="studio-attention"
            title={
              <>
                <bdi>{item.pending?.name ?? item.name}</bdi>
                {" · "}
                {words.status(shownStatus(item))}
              </>
            }
            action={
              <Button
                variant="tonal"
                size="sm"
                onPress={() => props.onOpen(item)}
              >
                <Trans>Open design</Trans>
              </Button>
            }
          >
            {reviewNote(item) ?? ""}
          </Callout>
        )}
      </For>

      <Section>
        <Tabs role="tablist" aria-label={t`Your designs`}>
          <For each={STUDIO_FILTERS}>
            {(id) => (
              <button
                type="button"
                role="tab"
                data-testid={`studio-tab-${id}`}
                aria-selected={filter() === id}
                onClick={() => setFilter(id)}
              >
                {filterLabel(id)}
                <i>{number(counts()[id])}</i>
              </button>
            )}
          </For>
        </Tabs>

        <Tools>
          <Search>
            <Icon name="magnifying-glass" size={16} />
            <input
              ref={(input) => props.searchRef?.(input)}
              type="search"
              data-testid="studio-search"
              aria-label={t`Search your designs`}
              placeholder={t`Search your designs`}
              value={query()}
              onInput={(e) => setQuery(e.currentTarget.value)}
            />
          </Search>
          <Chips role="group" aria-label={t`Type`}>
            <button
              type="button"
              aria-pressed={kind() === "all"}
              onClick={() => setKind("all")}
            >
              <Trans>All types</Trans>
            </button>
            <For each={kinds()}>
              {(entry) => (
                <button
                  type="button"
                  aria-pressed={kind() === entry}
                  onClick={() => setKind(entry)}
                >
                  {words.kind(entry)}
                </button>
              )}
            </For>
          </Chips>
        </Tools>

        {/* pick many, then delete them together */}
        <Show when={!props.readOnly && shownDeletable().length}>
          <Picking data-active={picked().size ? "" : undefined}>
            <Checkbox
              box
              data-testid="studio-pick-all"
              checked={allShownPicked()}
              indeterminate={someShownPicked() && !allShownPicked()}
              disabled={!!removing()}
              onChange={(event) => pickShown(event.currentTarget.checked)}
            >
              <Show when={picked().size} fallback={<Trans>Select all</Trans>}>
                <span data-testid="studio-picked-count">
                  <Plural
                    value={pickedItems().length}
                    one="# selected"
                    other="# selected"
                  />
                </span>
              </Show>
            </Checkbox>
            <Show when={picked().size}>
              <div>
                <Button
                  variant="text"
                  size="sm"
                  isDisabled={!!removing()}
                  onPress={() => setPicked(new Set<string>())}
                >
                  <Trans>Clear selection</Trans>
                </Button>
                <Button
                  variant="filled"
                  size="sm"
                  data-testid="studio-delete-picked"
                  data-danger
                  isDisabled={!pickedItems().length || !!removing()}
                  onPress={() => {
                    setFailed(0);
                    setAsking(true);
                  }}
                >
                  <Icon name="trash" size={16} />
                  <Trans>Delete for good</Trans>
                </Button>
              </div>
            </Show>
          </Picking>
        </Show>

        <Switch>
          <Match when={props.loading}>
            <List aria-busy="true" data-testid="studio-loading">
              <For each={[0, 1, 2]}>{() => <Skeleton />}</For>
            </List>
          </Match>
          <Match when={props.failed}>
            <Callout
              tone="error"
              title={<Trans>Your designs couldn't be loaded</Trans>}
              action={
                <Button
                  variant="tonal"
                  size="sm"
                  onPress={() => props.onRetry()}
                >
                  <Trans>Try again</Trans>
                </Button>
              }
            >
              <Trans>Check your connection and try again.</Trans>
            </Callout>
          </Match>
          <Match when={!props.items.length}>
            <Empty data-testid="studio-empty">
              <Icon name="sparkle" size={32} />
              <strong>
                <Trans>No designs yet</Trans>
              </strong>
              <Show when={!props.readOnly}>
                <Button variant="tonal" onPress={() => props.onNew()}>
                  <Trans>New design</Trans>
                </Button>
              </Show>
            </Empty>
          </Match>
          <Match when={!list().length}>
            <Empty data-testid="studio-empty">
              <Icon name="magnifying-glass" size={32} />
              <strong>
                <Trans>Nothing here</Trans>
              </strong>
              <p>
                <Trans>No design matches this tab, type and search.</Trans>
              </p>
            </Empty>
          </Match>
          <Match when={true}>
            <List data-testid="studio-list">
              <HeadRow aria-hidden="true">
                <span />
                <span />
                <span>
                  <Trans>Design</Trans>
                </span>
                <span>
                  <Trans>Status</Trans>
                </span>
                <span>
                  <Trans>Worn by</Trans>
                </span>
                <span>
                  <Trans>Published on</Trans>
                </span>
                <span />
              </HeadRow>
              <For each={shownList()}>
                {(item) => (
                  <Row
                    data-testid="studio-row"
                    data-id={item._id}
                    data-picked={isPicked(item._id) ? "" : undefined}
                  >
                    <PickCell>
                      <Show when={!props.readOnly && deletable(item)}>
                        <Checkbox
                          box
                          aria-label={t`Select ${item.pending?.name ?? item.name}`}
                          checked={isPicked(item._id)}
                          disabled={!!removing()}
                          onChange={(event) =>
                            pick(item._id, event.currentTarget.checked)
                          }
                        />
                      </Show>
                    </PickCell>
                    <Thumb
                      item={item}
                      private={props.perms.creator === "Suspended"}
                      avatar={props.avatar}
                      name={props.name}
                    />
                    <RowName
                      type="button"
                      onClick={() => props.onOpen(item)}
                      aria-label={t`Open ${item.pending?.name ?? item.name}`}
                    >
                      <strong>
                        <bdi>{item.pending?.name ?? item.name}</bdi>
                      </strong>
                      <small>
                        {words.kind(kindOf(item))}
                        {" · "}
                        <Trans>
                          Version{" "}
                          {number(item.pending?.revision ?? item.revision)}
                        </Trans>
                      </small>
                      <PhoneStatus>
                        <StatusMark status={shownStatus(item)} />
                      </PhoneStatus>
                    </RowName>
                    <Cell>
                      <StatusMark status={shownStatus(item)} />
                    </Cell>
                    <Cell>
                      {item.status === "Published"
                        ? number(item.popularity ?? 0)
                        : "—"}
                    </Cell>
                    <Cell>{date(item.published_at ?? undefined) || "—"}</Cell>
                    <RowActions>
                      <Show when={actionsOf(item, props.readOnly).edit}>
                        <Button
                          variant="text"
                          size="sm"
                          data-testid="studio-row-edit"
                          aria-label={t`Edit`}
                          onPress={() => props.onEdit(item)}
                        >
                          <Icon name="pencil-simple" size={16} />
                          <span data-label>
                            <Trans>Edit</Trans>
                          </span>
                        </Button>
                      </Show>
                    </RowActions>
                    <Show when={reviewNote(item)}>
                      <RowNote dir="auto">
                        <b>
                          <Trans>Reviewer's note:</Trans>
                        </b>{" "}
                        {reviewNote(item)}
                      </RowNote>
                    </Show>
                  </Row>
                )}
              </For>
            </List>
            <Show when={list().length > shownCount()}>
              <More>
                <Button
                  variant="tonal"
                  data-testid="studio-more"
                  onPress={() => setShownCount((count) => count + STUDIO_PAGE)}
                >
                  <Trans>Show more</Trans>
                </Button>
                <span>
                  {number(shownCount())} / {number(list().length)}
                </span>
              </More>
            </Show>
          </Match>
        </Switch>
      </Section>

      <Show when={props.perms.creator === "Active"}>
        <CreatorPublicName initial={!!props.perms.show_public_name} />
      </Show>

      <Dialog
        show={asking()}
        onClose={() => !removing() && setAsking(false)}
        title={
          <Plural
            value={pickedItems().length}
            one="Delete # design for good?"
            other="Delete # designs for good?"
          />
        }
        actions={[
          { text: <Trans>Cancel</Trans> },
          {
            text: <Trans>Delete for good</Trans>,
            onClick: () => {
              void removePicked();
              return false;
            },
          },
        ]}
        isDisabled={!!removing()}
      >
        <DeleteText data-testid="studio-delete-picked-dialog">
          <p>
            <Trans>
              They and their images are deleted for good. They leave Designs,
              and everyone wearing them loses them. This can't be undone.
            </Trans>
          </p>
          <Show when={pickedWorn() > 0}>
            <p>
              <Plural
                value={pickedWorn()}
                one="# person wears them now."
                other="# people wear them now."
              />
            </p>
          </Show>
          <Show when={removing()}>
            {(now) => (
              <p role="status">
                <Trans>
                  Deleting {now().done} of {now().total}…
                </Trans>
              </p>
            )}
          </Show>
          <Show when={failed() && !removing()}>
            <p role="alert" data-tone="bad">
              <Plural
                value={failed()}
                one="# design couldn't be deleted. Try again."
                other="# designs couldn't be deleted. Try again."
              />
            </p>
          </Show>
        </DeleteText>
      </Dialog>

      <Dialog
        show={specs()}
        onClose={() => setSpecs(false)}
        title={<Trans>Specs and templates</Trans>}
        size="lg"
      >
        <SpecsBody data-testid="studio-specs">
          <p>
            <Trans>
              Templates are guides: draw on a copy, then export without the
              guide marks.
            </Trans>
          </p>
          <For each={kinds()}>
            {(entry) => (
              <SpecCard>
                <header>
                  <strong>{words.kind(entry)}</strong>
                  <Show
                    when={entry === "frames"}
                    fallback={
                      <Button
                        variant="tonal"
                        size="sm"
                        onPress={() =>
                          void downloadTemplate(entry, guide(), direction())
                        }
                      >
                        <Icon name="download-simple" size={16} />
                        <Trans>Template</Trans>
                      </Button>
                    }
                  >
                    {/* a frame has a whole kit: template, example, palette */}
                    <Button
                      variant="tonal"
                      size="sm"
                      data-testid="studio-specs-frame-kit"
                      onPress={() => downloadFrameKit("kit")}
                    >
                      <Icon name="download-simple" size={16} />
                      <Trans>Frame kit</Trans>
                    </Button>
                  </Show>
                </header>
                {/* the guide itself, seen before it is downloaded */}
                <Show when={entry !== "frames"}>
                  <TemplatePreview
                    kind={entry}
                    words={guide()}
                    direction={direction()}
                  />
                </Show>
                <SpecFacts kind={entry} limits={limits()?.design_limits} />
                <Show when={entry === "frames" && props.onFrameGuide}>
                  <Button
                    variant="text"
                    size="sm"
                    onPress={() => {
                      setSpecs(false);
                      props.onFrameGuide?.();
                    }}
                  >
                    <Icon name="books" size={16} />
                    <Trans>How to design a frame</Trans>
                  </Button>
                </Show>
              </SpecCard>
            )}
          </For>
        </SpecsBody>
      </Dialog>
    </Page>
  );
}

/** A template drawn here, small, as it will download */
function TemplatePreview(props: {
  kind: CommunityKind;
  words: TemplateWords;
  direction: "ltr" | "rtl";
}) {
  const [url] = createResource(
    () => [props.kind, props.direction] as const,
    ([kind, direction]) => templatePicture(kind, props.words, direction),
  );
  onCleanup(() => {
    const made = url.latest;
    if (made) URL.revokeObjectURL(made);
  });
  return (
    <TemplateBox data-kind={props.kind}>
      <Show when={!url.loading && url()}>
        {(src) => <img src={src()} alt="" draggable={false} />}
      </Show>
    </TemplateBox>
  );
}

const TemplateBox = styled("div", {
  base: {
    display: "grid",
    placeItems: "center",
    minHeight: "96px",
    padding: "12px",
    borderRadius: "var(--z-radius, 10px)",
    // a checkerboard shows what is transparent
    backgroundColor: "var(--z-bg-sidebar)",
    backgroundImage:
      "conic-gradient(color-mix(in srgb, var(--z-fg-primary) 6%, transparent) 25%, transparent 0 50%, color-mix(in srgb, var(--z-fg-primary) 6%, transparent) 0 75%, transparent 0)",
    backgroundSize: "16px 16px",
    "& img": {
      display: "block",
      maxWidth: "100%",
      maxHeight: "220px",
      borderRadius: "6px",
    },
  },
});

/** What a type asks of its file, in numbers */
export function SpecFacts(props: {
  kind: CommunityKind;
  /** this person's file limits (`design_limits`); without them the base ones */
  limits?: DesignFileLimits | null;
}) {
  const { i18n } = useLingui();
  const spec = () => STUDIO_SPECS[props.kind];
  const megabytes = () =>
    new Intl.NumberFormat(i18n().locale, {
      maximumFractionDigits: 1,
    }).format(
      (props.limits
        ? props.kind === "effects"
          ? designLimits(props.limits).effectBytes
          : designLimits(props.limits).bytes
        : spec().maxBytes) / 1_000_000,
    );
  /** how long an animation may last, in seconds, for this person */
  const seconds = () =>
    props.limits
      ? props.kind === "effects"
        ? designLimits(props.limits).effectSeconds
        : designLimits(props.limits).seconds
      : spec().maxSeconds;
  return (
    <SpecList>
      <div>
        <dt>
          <Trans>Size</Trans>
        </dt>
        <dd dir="ltr">
          {spec().width} × {spec().height} px
        </dd>
      </div>
      <div>
        <dt>
          <Trans>Format</Trans>
        </dt>
        <dd>
          <Switch>
            <Match when={props.kind === "frames"}>
              <Trans>
                PNG, animated PNG, WebP or GIF, with a transparent background
              </Trans>
            </Match>
            <Match when={spec().mustMove}>
              <Trans>Animated PNG, GIF or WebP</Trans>
            </Match>
            <Match when={true}>
              <Trans>PNG, animated PNG, GIF or WebP</Trans>
            </Match>
          </Switch>
        </dd>
      </div>
      <div>
        <dt>
          <Trans>File size</Trans>
        </dt>
        <dd>
          <Trans>Up to {megabytes()} MB</Trans>
        </dd>
      </div>
      <div>
        <dt>
          <Trans>Animation</Trans>
        </dt>
        <dd>
          <Switch>
            <Match when={props.kind === "frames"}>
              <Trans>
                Allowed, any length, up to {FRAME_MAX_FRAMES} frames. People who
                turn motion off see it as a still picture.
              </Trans>
            </Match>
            <Match when={spec().mustMove}>
              <Trans>Plays once, up to {seconds()} seconds, no flashing</Trans>
            </Match>
            <Match when={true}>
              <Trans>Optional, up to {seconds()} seconds</Trans>
            </Match>
          </Switch>
        </dd>
      </div>
      <div>
        <dt>
          <Trans>Safe area</Trans>
        </dt>
        <dd>
          <Switch>
            <Match when={props.kind === "decorations"}>
              <Trans>Leave the middle two thirds clear for the avatar</Trans>
            </Match>
            <Match when={props.kind === "nameplates"}>
              <Trans>16 px are cropped at the top and bottom</Trans>
            </Match>
            <Match when={props.kind === "frames"}>
              <Trans>Keep the card clear 20 px in from its edge</Trans>
            </Match>
            <Match when={true}>
              <Trans>Keep at least half of each frame transparent</Trans>
            </Match>
          </Switch>
        </dd>
      </div>
    </SpecList>
  );
}

const Stats = styled("div", {
  base: {
    display: "grid",
    // one column per figure: five, or six with today's count
    gridAutoFlow: "column",
    gridAutoColumns: "minmax(0, 1fr)",
    borderRadius: "var(--z-box-radius)",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
    "& > div": {
      display: "flex",
      flexDirection: "column",
      minWidth: 0,
      padding: "16px 20px",
      borderInlineStart: "1px solid var(--z-border-subtle)",
    },
    "& > div:first-child": { borderInlineStart: "none" },
    "& strong": {
      fontSize: "22px",
      lineHeight: "30px",
      fontWeight: 700,
      textAlign: "start",
    },
    "& span": {
      fontSize: "13px",
      lineHeight: "20px",
      color: "var(--z-fg-muted)",
    },
    "@container (max-width: 760px)": {
      gridAutoFlow: "row",
      gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
      "& > div": {
        padding: "16px",
        borderBlockStart: "1px solid var(--z-border-subtle)",
      },
      "& > div:nth-child(odd)": { borderInlineStart: "none" },
      "& > div:nth-child(-n + 2)": { borderBlockStart: "none" },
      "& > div:last-child": { gridColumn: "1 / -1" },
    },
  },
});

const Section = styled("section", {
  base: { display: "flex", flexDirection: "column", gap: "16px", minWidth: 0 },
});

const Tabs = styled("div", {
  base: {
    display: "flex",
    gap: "4px",
    borderBlockEnd: "1px solid var(--z-border-subtle)",
    overflowX: "auto",
    scrollbarWidth: "none",
    "& button": {
      flex: "none",
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      height: "44px",
      paddingInline: "12px",
      border: "none",
      borderBlockEnd: "2px solid transparent",
      background: "none",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 500,
      color: "var(--z-fg-secondary)",
      whiteSpace: "nowrap",
      cursor: "pointer",
      _hover: { color: "var(--z-fg-primary)" },
      _focusVisible: {
        outline: "2px solid var(--z-focus)",
        outlineOffset: "-2px",
      },
    },
    "& button[aria-selected='true']": {
      fontWeight: 600,
      color: "var(--z-fg-primary)",
      borderBlockEndColor: "var(--z-accent-fill)",
    },
    "& i": {
      fontStyle: "normal",
      fontSize: "12px",
      lineHeight: "20px",
      paddingInline: "8px",
      borderRadius: "var(--z-radius-pill, 999px)",
      background: "var(--z-bg-raised)",
      color: "var(--z-fg-muted)",
    },
  },
});

const Tools = styled("div", {
  base: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px" },
});

const Search = styled("label", {
  base: {
    flex: "1 1 240px",
    display: "flex",
    alignItems: "center",
    gap: "8px",
    height: "40px",
    paddingInline: "12px",
    borderRadius: "var(--z-radius, 10px)",
    border: "1px solid var(--z-border-subtle)",
    background: "var(--z-bg-raised)",
    color: "var(--z-fg-muted)",
    "--z-icon-color": "currentColor",
    "&:focus-within": { borderColor: "var(--z-focus)" },
    "& input": {
      flex: 1,
      minWidth: 0,
      height: "100%",
      border: "none",
      outline: "none",
      background: "none",
      font: "inherit",
      fontSize: "14px",
      color: "var(--z-fg-primary)",
      textAlign: "start",
      "&::placeholder": { color: "var(--z-fg-muted)" },
    },
    _phone: { height: "44px", flexBasis: "100%" },
  },
});

const Chips = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px",
    "& button": {
      height: "32px",
      paddingInline: "12px",
      borderRadius: "var(--z-radius-pill, 999px)",
      border: "1px solid var(--z-border-subtle)",
      background: "none",
      font: "inherit",
      fontSize: "13px",
      color: "var(--z-fg-secondary)",
      whiteSpace: "nowrap",
      cursor: "pointer",
      _hover: { color: "var(--z-fg-primary)" },
      _focusVisible: {
        outline: "2px solid var(--z-focus)",
        outlineOffset: "2px",
      },
      _phone: { height: "44px", paddingInline: "16px" },
    },
    "& button[aria-pressed='true']": {
      borderColor: "var(--z-accent-fill)",
      background: "color-mix(in srgb, var(--z-accent-fill) 14%, transparent)",
      color: "var(--z-accent-text)",
    },
  },
});

const List = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    borderRadius: "var(--z-shape-card, 14px)",
    border: "1px solid var(--z-border-subtle)",
    background: "var(--z-bg-sidebar)",
    overflow: "hidden",
  },
});

/** Designs shown at once in the list, and added by Show more */
const STUDIO_PAGE = 25;

/** Show more, under the list */
const More = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "12px",
    paddingBlock: "8px",
    "& > span": { fontSize: "13px", color: "var(--z-fg-muted)" },
  },
});

const columns = "28px 88px minmax(0, 1.6fr) minmax(0, 1fr) 120px 140px auto";

/** Select all and what to do with the picked designs, over the list */
const Picking = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "8px 16px",
    minHeight: "44px",
    // the box in line with the rows' boxes under it (16 px in, then the
    // middle of their 28 px column)
    padding: "4px 20px",
    borderRadius: "var(--z-shape-card, 14px)",
    border: "1px solid transparent",
    transition: "background-color 120ms, border-color 120ms",
    "&[data-active]": {
      background: "var(--z-bg-raised)",
      borderColor: "var(--z-border-subtle)",
    },
    "& > div": { display: "flex", gap: "8px", alignItems: "center" },
    "& button[data-danger]": {
      background: "var(--z-danger)",
      color: "#fff",
      "--z-icon-color": "currentColor",
    },
  },
});

/** The row's checkbox */
const PickCell = styled("div", {
  base: { display: "grid", placeItems: "center", minWidth: 0 },
});

/** The words of the delete-many dialog */
const DeleteText = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    "& p": { margin: 0, lineHeight: "20px" },
    "& [data-tone='bad']": { color: "var(--z-danger)" },
  },
});

const HeadRow = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: columns,
    gap: "16px",
    alignItems: "center",
    padding: "8px 16px",
    fontSize: "12px",
    lineHeight: "20px",
    color: "var(--z-fg-muted)",
    borderBlockEnd: "1px solid var(--z-border-subtle)",
    "@container (max-width: 760px)": { display: "none" },
  },
});

const Row = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: columns,
    gap: "8px 16px",
    alignItems: "center",
    padding: "12px 16px",
    borderBlockStart: "1px solid var(--z-border-subtle)",
    "&:first-child, [aria-hidden] + &": { borderBlockStart: "none" },
    "&[data-picked]": {
      background: "color-mix(in srgb, var(--z-accent-fill) 8%, transparent)",
    },
    "@container (max-width: 760px)": {
      gridTemplateColumns: "28px 64px minmax(0, 1fr) auto",
      gap: "8px 12px",
    },
  },
});

const RowName = styled("button", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    minWidth: 0,
    minHeight: "44px",
    justifyContent: "center",
    padding: 0,
    border: "none",
    background: "none",
    font: "inherit",
    color: "inherit",
    textAlign: "start",
    cursor: "pointer",
    borderRadius: "var(--z-radius-xs, 6px)",
    "& strong": {
      maxWidth: "100%",
      overflow: "hidden",
      whiteSpace: "nowrap",
      textOverflow: "ellipsis",
      fontSize: "15px",
      lineHeight: "24px",
      fontWeight: 600,
    },
    "& small": {
      fontSize: "13px",
      lineHeight: "20px",
      color: "var(--z-fg-muted)",
    },
    "&:hover strong": { textDecoration: "underline" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
  },
});

/** the state under the name where the table has no column for it */
const PhoneStatus = styled("span", {
  base: {
    display: "none",
    "@container (max-width: 760px)": { display: "inline-flex" },
  },
});

const Cell = styled("div", {
  base: {
    minWidth: 0,
    fontSize: "14px",
    lineHeight: "22px",
    color: "var(--z-fg-secondary)",
    fontVariantNumeric: "tabular-nums",
    "@container (max-width: 760px)": { display: "none" },
  },
});

const RowActions = styled("div", {
  base: {
    display: "flex",
    justifyContent: "flex-end",
    gap: "4px",
    _phone: { "& button": { minHeight: "44px", minWidth: "44px" } },
    // a narrow list: the pencil alone, so the name keeps its room
    "@container (max-width: 760px)": {
      "& [data-label]": { display: "none" },
      "& button": { paddingInline: "10px" },
    },
  },
});

const RowNote = styled("p", {
  base: {
    gridColumn: "2 / -1",
    margin: 0,
    padding: "8px 12px",
    borderRadius: "var(--z-box-radius)",
    background: "var(--z-box-bg)",
    fontSize: "13px",
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
    overflowWrap: "anywhere",
    "& b": { fontWeight: 600, color: "var(--z-fg-primary)" },
    "@container (max-width: 760px)": { gridColumn: "1 / -1" },
    border: "var(--z-box-border)",
  },
});

/** a row that is still loading: a tile and two lines */
function Skeleton() {
  return (
    <SkeletonRow>
      <i />
      <span>
        <i />
        <i />
      </span>
    </SkeletonRow>
  );
}

const SkeletonRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "16px",
    padding: "12px 16px",
    borderBlockStart: "1px solid var(--z-border-subtle)",
    "&:first-child": { borderBlockStart: "none" },
    "& i": {
      display: "block",
      borderRadius: "var(--z-radius-xs, 6px)",
      background: "var(--z-bg-raised)",
    },
    "& > i": {
      flex: "none",
      width: "88px",
      height: "56px",
      borderRadius: "var(--z-radius, 10px)",
    },
    "& > span": {
      flex: 1,
      display: "flex",
      flexDirection: "column",
      gap: "10px",
    },
    "& > span i:first-child": { width: "30%", height: "14px" },
    "& > span i:last-child": { width: "18%", height: "10px" },
  },
});

const Empty = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "8px",
    padding: "48px 24px",
    borderRadius: "var(--z-box-radius)",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
    textAlign: "center",
    "--z-icon-color": "var(--z-fg-muted)",
    "& strong": { fontSize: "18px", lineHeight: "26px", fontWeight: 600 },
    "& p": {
      margin: "0 0 8px",
      maxWidth: "44ch",
      fontSize: "14px",
      lineHeight: "22px",
      color: "var(--z-fg-secondary)",
    },
    _phone: { "& button": { minHeight: "44px" } },
  },
});

const SpecsBody = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    "& > p": {
      margin: 0,
      fontSize: "14px",
      lineHeight: "22px",
      color: "var(--z-fg-secondary)",
    },
  },
});

const SpecCard = styled("section", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    padding: "16px",
    borderRadius: "var(--z-shape-card, 14px)",
    border: "1px solid var(--z-border-subtle)",
    "& header": {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "12px",
    },
    "& header strong": { fontSize: "15px", fontWeight: 600 },
    _phone: { "& button": { minHeight: "44px" } },
  },
});
