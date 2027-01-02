import {
  ErrorBoundary,
  For,
  Match,
  Show,
  Switch,
  createMemo,
  createSignal,
  onCleanup,
} from "solid-js";
import { createStore, produce } from "solid-js/store";

import { Plural, Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useError } from "@revolt/i18n";
import { useInstance } from "@revolt/instance";
import {
  Button,
  FloatingSelect,
  MenuItem,
  Segmented,
  SettingsRow,
  SettingsSection,
} from "@revolt/ui";
import { animationLengthOf } from "@revolt/ui/components/utils/animationLength";
import { Icon } from "@revolt/ui/icons/Icon";

import {
  type CommunityItem,
  type CommunityKind,
  type CommunityPermissions,
  CREATOR_TERMS_VERSION,
  communityApi,
  communityErrorType,
  designLimits,
  isDailyLimit,
} from "../communityApi";

import { checkFlashingAside, dropWaitingFlashChecks } from "./flashPool";
import { type PreviewPlace, LivePreview, PREVIEW_PLACES } from "./LivePreview";
import {
  type PackItem,
  type PackProblem,
  type Sent,
  PACK_MAX_ITEMS,
  designsLeft,
  kindOfItem,
  packItems,
  packProblem,
  packTooBig,
  sentAtStart,
} from "./packModel";
import {
  Actions,
  Callout,
  Crumbs,
  FlashSpot,
  Page,
  PageHead,
  useStudioWords,
} from "./parts";
import { PickBox } from "./PickBox";
import { useRefusalWords } from "./refusalWords";
import { Bar } from "./StudioEditor";
import { type RightsAnswers, emptyRights, rightsInput } from "./studioModel";
import { VideoError, videoToWebp } from "./videoToWebp";
import { ZipError, listZip, readZipEntry } from "./zip";

const CREATOR_TERMS_URL = "https://zrzur.com/legal/creator-terms";

type Row = PackItem & {
  /** a picture of it, once taken out of the archive */
  url?: string;
  sent?: Sent;
  error?: string;
};

/** Bytes of full pictures a pack keeps for its previews */
const PICTURE_BUDGET = 150_000_000;

/** A small still picture of a design, for the previews of a big pack */
async function still(bitmap: ImageBitmap) {
  const scale = Math.min(1, 192 / Math.max(bitmap.width, bitmap.height));
  const canvas = new OffscreenCanvas(
    Math.max(1, Math.round(bitmap.width * scale)),
    Math.max(1, Math.round(bitmap.height * scale)),
  );
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.convertToBlob({ type: "image/png" });
}

/** Plain rate limits are waited out; a refusal is not */
async function patiently<T>(run: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await run();
    } catch (error) {
      const { status, type, retryAfter } = (error ?? {}) as {
        status?: number;
        type?: string;
        retryAfter?: number;
      };
      const plain = !type || type === "Unknown" || type === "RateLimited";
      if (status !== 429 || !plain || attempt >= 6) throw error;
      await new Promise((done) =>
        setTimeout(done, Math.min(30_000, retryAfter ?? 2_000)),
      );
    }
  }
}

/** Files read out of the archive at once: a big pack is read in parallel */
const READ_AT_ONCE = 6;
/** Moving files waiting for their flash check at most (each held in memory) */
const CHECKS_WAITING = 12;
/** Videos made into pictures at once (each holds its frames in memory) */
const VIDEOS_AT_ONCE = 1;
/** Designs sent at once: the server takes a few side by side */
const SEND_AT_ONCE = 3;

/**
 * Run `work` on every item, at most `limit` at a time, in list order
 * (each worker takes the next one): a pack of hundreds reads in a fraction
 * of the time one after another took
 */
async function atOnce<T>(
  list: T[],
  limit: number,
  work: (item: T, index: number) => Promise<void>,
) {
  let next = 0;
  const one = async () => {
    for (let index = next++; index < list.length; index = next++)
      await work(list[index], index);
  };
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, one));
}

/** A WebM's size and length, from its metadata only (nothing is decoded) */
function videoFacts(url: string) {
  return new Promise<{ width: number; height: number; length?: number }>(
    (done, fail) => {
      const video = document.createElement("video");
      video.preload = "metadata";
      video.muted = true;
      video.onloadedmetadata = () => {
        const seconds = video.duration;
        done({
          width: video.videoWidth,
          height: video.videoHeight,
          length:
            Number.isFinite(seconds) && seconds > 0
              ? Math.round(seconds * 1000)
              : undefined,
        });
        video.removeAttribute("src");
        video.load();
      };
      video.onerror = () => fail(new Error("webm"));
      video.src = url;
    },
  );
}

/**
 * A pack of ready designs from one ZIP: every image in it is listed with
 * its picture, a name to edit and its type, checked by the same rules as a
 * single design, and sent one after another as drafts or published.
 */
export function StudioPack(props: {
  perms: CommunityPermissions;
  /** designs the creator keeps now (not withdrawn) */
  kept: number;
  effects: boolean;
  frames: boolean;
  dialog: boolean;
  onLeave: () => void;
  onBack: () => void;
  /** the creator's own picture and name, for the preview */
  avatar?: string;
  name: string;
  /** the designs that were made, newest first */
  onSent: (items: CommunityItem[]) => void;
}) {
  const { t } = useLingui();
  const client = useClient();
  const instance = useInstance();
  const err = useError();
  const refusalWords = useRefusalWords();
  const words = useStudioWords();

  const [archive, setArchive] = createSignal<File>();
  const [rows, setRows] = createStore<Row[]>([]);
  const [packKind, setPackKind] = createSignal<CommunityKind>("decorations");
  const [failure, setFailure] = createSignal<string>();
  const [cut, setCut] = createSignal(false);
  const [reading, setReading] = createSignal(false);
  /** files read out of the pack so far */
  const [progress, setProgress] = createSignal({ done: 0, total: 0 });
  /** videos made into pictures so far */
  const [videoProgress, setVideoProgress] = createSignal({
    done: 0,
    total: 0,
  });
  /** moving designs checked for flashes so far */
  const [flashProgress, setFlashProgress] = createSignal({
    done: 0,
    total: 0,
  });
  const [sending, setSending] = createSignal<"drafts" | "publish">();
  const [finished, setFinished] = createSignal(false);
  const [publish, setPublish] = createSignal(false);
  const [rights, setRights] = createSignal<RightsAnswers>(emptyRights());
  const [dragging, setDragging] = createSignal(false);
  /** the design shown in the preview (its path in the archive) */
  const [looking, setLooking] = createSignal<string>();
  const [place, setPlace] = createSignal<PreviewPlace>();

  /** what this pack is still read for; a new pick stops the old reading */
  let reads = 0;
  let input: HTMLInputElement | undefined;

  const urls = new Set<string>();
  /** the animated WebP made of each video, by its path in the archive */
  const pictures = new Map<string, Blob>();
  const forget = () => {
    urls.forEach((url) => URL.revokeObjectURL(url));
    urls.clear();
    pictures.clear();
  };
  onCleanup(() => {
    reads++;
    dropWaitingFlashChecks();
    forget();
  });

  const kinds = createMemo(() => {
    const open: CommunityKind[] = ["decorations", "nameplates"];
    if (props.effects) open.push("effects");
    if (props.frames) open.push("frames");
    return open;
  });

  const kindOf = (row: Row) => kindOfItem(row, packKind());
  const problemOf = (row: Row): PackProblem | "closed" | undefined =>
    kinds().includes(kindOf(row))
      ? packProblem(row, kindOf(row), props.perms.design_limits)
      : "closed";

  // what was sent already is never sent twice
  const chosen = () => rows.filter((row) => row.include && row.sent !== "sent");
  const ready = () => chosen().filter((row) => !problemOf(row));
  const blocked = () => chosen().length - ready().length;
  const left = () => designsLeft(props.perms, props.kept);
  /** what will go out: as many ready ones as the limits allow */
  const going = () => {
    const room = left();
    return room === undefined ? ready() : ready().slice(0, room);
  };
  const over = () => ready().length - going().length;
  const hasEffect = () => going().some((row) => kindOf(row) === "effects");
  const promise = () => rightsInput(rights());
  /** The batch on its way: what an earlier one sent does not count */
  const [batch, setBatch] = createSignal<Set<string>>(new Set());
  const underway = () => {
    const mine = rows.filter((row) => batch().has(row.id));
    const past = mine.filter(
      (row) => row.sent === "sent" || row.sent === "failed",
    ).length;
    return { now: Math.min(past + 1, mine.length), of: mine.length };
  };
  const counts = () => ({
    sent: rows.filter((row) => row.sent === "sent").length,
    failed: rows.filter((row) => row.sent === "failed").length,
    limit: rows.filter((row) => row.sent === "limit").length,
  });

  async function open(file: File | undefined) {
    if (!file || sending()) return;
    const read = ++reads;
    dropWaitingFlashChecks();
    forget();
    setRows([]);
    setProgress({ done: 0, total: 0 });
    setVideoProgress({ done: 0, total: 0 });
    setFlashProgress({ done: 0, total: 0 });
    setFailure(undefined);
    setFinished(false);
    setCut(false);
    setArchive(file);
    setReading(true);
    try {
      const entries = await listZip(file);
      if (read !== reads) return;
      const items = packItems(entries);
      setCut(packTooBig(entries));
      if (!items.length) {
        setFailure(
          t`No designs in this ZIP. Use PNG, GIF, WebP or WebM files.`,
        );
        return;
      }
      setRows(items);
      setProgress({ done: 0, total: items.length });
      // pictures and sizes, several files at a time; only those being read
      // are held in memory, so a big pack never sits in memory at once.
      // The first ~150 MB keep their own picture (it moves, as it will on a
      // profile); after that a small still one, so a pack of any size stays
      // light. A moving file's flash check starts as soon as it is read, in
      // the workers, while the rest are still being read.
      let kept = 0;
      let measured = 0;
      const checks: Promise<void>[] = [];
      // reading waits while too many files wait for their check, so memory
      // stays small whatever the pack holds
      let waiting = 0;
      const room: (() => void)[] = [];
      /** the flash check of a moving picture, in the workers, not waited for */
      const checkLater = async (blob: Blob, type: string, index: number) => {
        setFlashProgress((now) => ({ ...now, total: now.total + 1 }));
        while (waiting >= CHECKS_WAITING)
          await new Promise<void>((done) => room.push(done));
        if (read !== reads) return;
        waiting++;
        checks.push(
          blob
            .arrayBuffer()
            .then((bytes) =>
              checkFlashingAside(bytes, type, kindOf(rows[index])),
            )
            .then((flash) => {
              if (read !== reads) return;
              if (flash) setRows(index, { flash });
            })
            // the server checks it on upload all the same
            .catch(() => undefined)
            .finally(() => {
              waiting--;
              room.shift()?.();
              if (read === reads)
                setFlashProgress((now) => ({ ...now, done: now.done + 1 }));
            }),
        );
      };
      await atOnce(items, READ_AT_ONCE, async (item, index) => {
        if (read !== reads) return;
        try {
          if (item.entry.size > 8_000_000 || item.entry.encrypted) {
            setRows(index, { width: 0, height: 0 });
            return;
          }
          const blob = await readZipEntry(file, item.entry, item.type);
          if (read !== reads) return;
          if (item.type === "video/webm") {
            // the media server turns a WebM into the moving picture (and
            // checks it for flashes): here only its size and length
            const url = URL.createObjectURL(blob);
            urls.add(url);
            const facts = await videoFacts(url);
            if (read !== reads) return;
            setRows(index, { url, ...facts, video: "converting" });
            return;
          }
          const bitmap = await createImageBitmap(blob);
          const length = await animationLengthOf(blob);
          const size = { width: bitmap.width, height: bitmap.height, length };
          let shown: Blob = blob;
          if (kept + blob.size > PICTURE_BUDGET) {
            shown = await still(bitmap);
          } else {
            kept += blob.size;
          }
          bitmap.close();
          if (read !== reads) return;
          const url = URL.createObjectURL(shown);
          urls.add(url);
          setRows(index, { url, ...size });
          if (length && size.width) await checkLater(blob, item.type, index);
        } catch {
          setRows(index, { width: 0, height: 0 });
        } finally {
          if (read === reads)
            setProgress({ done: ++measured, total: items.length });
        }
      });
      // then the videos, made into animated WebP pictures one at a time
      // (the slow part): the server takes a picture at once, and the flash
      // check and the preview see what will be shown
      const videos = rows
        .map((row, index) => ({ row, index }))
        .filter(
          ({ row }) =>
            row.video === "converting" && problemOf(row) === "converting",
        );
      setVideoProgress({ done: 0, total: videos.length });
      await atOnce(videos, VIDEOS_AT_ONCE, async ({ row, index }) => {
        if (read !== reads) return;
        const kind = kindOf(row);
        const limits = designLimits(props.perms.design_limits);
        try {
          const video = await readZipEntry(file, row.entry, row.type);
          const picture = await videoToWebp(video, {
            maxBytes: kind === "effects" ? limits.effectBytes : limits.bytes,
            maxSeconds:
              kind === "effects" ? limits.effectSeconds : limits.seconds,
          });
          if (read !== reads) return;
          pictures.set(row.id, picture.blob);
          const url = URL.createObjectURL(picture.blob);
          urls.add(url);
          setRows(index, {
            url,
            width: picture.width,
            height: picture.height,
            length: picture.length,
            bytes: picture.blob.size,
            video: "ready",
          });
          await checkLater(picture.blob, "image/webp", index);
        } catch (error) {
          if (read !== reads) return;
          setRows(index, {
            video:
              error instanceof VideoError && error.reason === "too-big"
                ? "too-big"
                : "failed",
          });
        } finally {
          if (read === reads)
            setVideoProgress((now) => ({ ...now, done: now.done + 1 }));
        }
      });
      await Promise.all(checks);
    } catch (error) {
      if (read !== reads) return;
      setArchive(undefined);
      setFailure(
        error instanceof ZipError && error.reason === "not-zip"
          ? t`That isn't a ZIP file.`
          : t`This ZIP can't be read. It may be damaged.`,
      );
    } finally {
      if (read === reads) setReading(false);
    }
  }

  async function send() {
    const file = archive();
    const list = going();
    const publishing = publish();
    if (!file || !list.length || sending()) return;
    if (publishing && !promise()) return;
    setSending(publishing ? "publish" : "drafts");
    setFinished(false);
    const made: CommunityItem[] = [];
    const ids = new Set(list.map((row) => row.id));
    setBatch(ids);
    setRows(
      produce((all) => {
        for (const row of all) {
          row.error = undefined;
          row.sent = sentAtStart(row.sent, ids.has(row.id));
        }
      }),
    );

    const at = (id: string) => rows.findIndex((row) => row.id === id);
    let stopped = false;
    // in the pack's order, whichever finishes first
    const done: (CommunityItem | undefined)[] = new Array(list.length);
    // a few at a time: a pack of hundreds was sent one after another
    await atOnce(list, SEND_AT_ONCE, async (row, order) => {
      const index = at(row.id);
      if (stopped) {
        setRows(index, "sent", "limit");
        return;
      }
      setRows(index, "sent", "sending");
      const kind = kindOf(row);
      try {
        // a video goes as the picture made of it
        const picture = pictures.get(row.id);
        const blob = picture ?? (await readZipEntry(file, row.entry, row.type));
        const named = row.entry.path.split("/").pop() ?? "design";
        const upload = new File(
          [blob],
          picture ? named.replace(/\.[^.]+$/, "") + ".webp" : named,
          { type: picture ? "image/webp" : row.type },
        );
        const fileId = await patiently(() =>
          client().uploadFile(
            kind === "effects" ? "effects" : "decorations",
            upload,
            instance.mediaUrl,
          ),
        );
        // the limit was reached by another one meanwhile: this file is not
        // made into a design
        if (stopped) {
          setRows(index, "sent", "limit");
          return;
        }
        const item = await patiently(() =>
          communityApi.create(client(), kind, {
            name: row.name.trim(),
            file: fileId,
            submit: publishing,
            ...(publishing ? { rights: promise() } : {}),
          }),
        );
        done[order] = item;
        setRows(index, "sent", "sent");
      } catch (error) {
        const type = communityErrorType(error);
        if (isDailyLimit(error) || type === "TooManyCommunityItems") {
          stopped = true;
          setRows(index, { sent: "limit" });
        } else {
          // the machine check's words, as the single design editor says them
          const words = refusalWords(error, kind, props.perms.design_limits);
          setRows(index, { sent: "failed", error: words ?? err(error) });
        }
      }
    });
    // newest first, as one after another made them
    for (const item of done) if (item) made.unshift(item);
    setSending(undefined);
    setFinished(true);
    if (made.length) props.onSent(made);
  }

  const problemWords = (problem: PackProblem | "closed", row: Row) => {
    // the same words for everyone; the number is this person's limit
    const limits = designLimits(props.perms.design_limits);
    const COMMUNITY_MAX_DIMENSION = limits.dimension;
    if (problem === "flashing" && row.flash) {
      const where = {
        top: t`at the top`,
        middle: t`in the middle`,
        bottom: t`at the bottom`,
        everywhere: t`across the picture`,
      }[row.flash.region];
      const tenth = new Intl.NumberFormat(undefined, {
        maximumFractionDigits: 1,
      });
      const from = tenth.format(row.flash.from);
      const to = tenth.format(row.flash.to);
      return t`Flashes too much ${where}, ${from}–${to} s`;
    }
    if (problem === "too-long") {
      const seconds =
        kindOf(row) === "effects" ? limits.effectSeconds : limits.seconds;
      const plays = Math.round((row.length ?? 0) / 100) / 10;
      return t`Plays ${plays} s, the limit is ${seconds} s`;
    }
    return {
      name: t`Name needs 2 to 32 characters`,
      type: t`Format not allowed`,
      size: t`File too large`,
      "webm-size": t`File too large`,
      dimension: t`Larger than ${COMMUNITY_MAX_DIMENSION} px`,
      shape: t`Must be 9:16`,
      "frame-size": t`Must be 800 × 1020 px`,
      unreadable: t`Can't be read`,
      flashing: t`Flashes too much`,
      converting: t`Making the video into a picture…`,
      video: t`This video can't be read. Export it again as a VP8 or VP9 WebM.`,
      "video-size": t`Too large, even at a lower quality. Make it shorter or smaller.`,
      closed: t`This type isn't open yet`,
    }[problem];
  };

  const kindWords = (kind: CommunityKind) => words.kind(kind);

  const allOn = () => rows.length > 0 && rows.every((row) => row.include);
  const someOn = () => rows.some((row) => row.include);
  const toggleAll = (on: boolean) =>
    setRows(
      produce((all) => {
        for (const row of all) if (row.sent !== "sent") row.include = on;
      }),
    );
  const unlimited = () => !!props.perms.unlimited_designs;

  const limitText = () =>
    unlimited()
      ? t`No limits`
      : props.perms.max_designs_per_day
        ? `${props.perms.designs_today ?? 0} / ${props.perms.max_designs_per_day}`
        : `${props.kept} / ${props.perms.max_designs ?? 50}`;

  /** what the preview shows: the design picked, else the first one */
  const shown = () =>
    rows.find((row) => row.id === looking() && row.url) ??
    rows.find((row) => row.url);
  const look = (row: Row) => {
    setLooking(row.id);
    setPlace(undefined);
  };
  const placesOf = (row: Row) => PREVIEW_PLACES[kindOf(row)];
  const placeOf = (row: Row) => {
    const wanted = place();
    return wanted && placesOf(row).includes(wanted) ? wanted : placesOf(row)[0];
  };
  const placeWords = (id: PreviewPlace) =>
    ({
      profile: t`Profile`,
      members: t`Member list`,
      message: t`Message`,
      sizes: t`Sizes`,
    })[id];

  const yesNo = (value: boolean | undefined) =>
    value === undefined ? undefined : value ? "yes" : "no";

  return (
    <Page data-dialog={props.dialog ? "" : undefined} data-testid="studio-pack">
      <Show when={!props.dialog}>
        <Crumbs aria-label={t`You are here`}>
          <button type="button" onClick={() => props.onLeave()}>
            <Trans>Designs</Trans>
          </button>
          <span aria-hidden="true">/</span>
          <button type="button" onClick={() => props.onBack()}>
            <Trans>Creator Studio</Trans>
          </button>
          <span aria-hidden="true">/</span>
          <b>
            <Trans>Upload pack</Trans>
          </b>
        </Crumbs>
      </Show>

      <PageHead>
        <div>
          <h1>
            <Trans>Upload pack</Trans>
          </h1>
        </div>
      </PageHead>

      <input
        ref={input}
        type="file"
        accept=".zip,application/zip,application/x-zip-compressed"
        hidden
        data-testid="pack-input"
        onChange={(event) => {
          void open(event.currentTarget.files?.[0]);
          event.currentTarget.value = "";
        }}
      />

      <Layout>
        <Body
          data-over={dragging() ? "" : undefined}
          onDragOver={(event: DragEvent) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={(event: DragEvent) => {
            if (
              !(event.currentTarget as HTMLElement).contains(
                event.relatedTarget as Node | null,
              )
            )
              setDragging(false);
          }}
          onDrop={(event: DragEvent) => {
            event.preventDefault();
            setDragging(false);
            void open(event.dataTransfer?.files?.[0]);
          }}
        >
          <SettingsSection title={<Trans>Pack</Trans>}>
            <SettingsRow
              icon={<Icon name="archive" size={20} />}
              title={
                <Show
                  when={archive()}
                  fallback={<Trans>Drop your ZIP file here</Trans>}
                >
                  {(file) => <bdi>{file().name}</bdi>}
                </Show>
              }
              description={
                <Switch
                  fallback={
                    <Trans>PNG, animated PNG, GIF, WebP or WebM (video)</Trans>
                  }
                >
                  <Match when={reading() && progress().done < progress().total}>
                    <span data-testid="pack-reading">
                      <Trans>
                        Reading {progress().done} of {progress().total}…
                      </Trans>
                    </span>
                  </Match>
                  <Match
                    when={
                      reading() && videoProgress().done < videoProgress().total
                    }
                  >
                    <span data-testid="pack-video-progress">
                      <Trans>
                        Making videos into pictures: {videoProgress().done} of{" "}
                        {videoProgress().total}
                      </Trans>
                    </span>
                  </Match>
                  <Match when={reading() && flashProgress().total}>
                    <span data-testid="pack-flash-progress">
                      <Trans>
                        Checking for flashes: {flashProgress().done} of{" "}
                        {flashProgress().total}
                      </Trans>
                    </span>
                  </Match>
                  <Match when={reading()}>
                    <Trans>Reading…</Trans>
                  </Match>
                </Switch>
              }
              control={() => (
                <Button
                  variant={archive() ? "tonal" : "filled"}
                  data-testid="pack-choose"
                  isDisabled={!!sending()}
                  onPress={() => input?.click()}
                >
                  <Show
                    when={archive()}
                    fallback={<Trans>Choose a file</Trans>}
                  >
                    <Trans>Choose another</Trans>
                  </Show>
                </Button>
              )}
            />
            <SettingsRow
              icon={<Icon name="squares-four" size={20} />}
              title={<Trans>Type</Trans>}
              description={<Trans>For files outside a type folder</Trans>}
              control={(ids) => (
                <FloatingSelect
                  aria-labelledby={ids.labelId}
                  value={packKind()}
                  disabled={!!sending()}
                  onChange={(event) =>
                    setPackKind(event.currentTarget.value as CommunityKind)
                  }
                >
                  <For each={kinds()}>
                    {(kind) => (
                      <MenuItem value={kind}>{kindWords(kind)}</MenuItem>
                    )}
                  </For>
                </FloatingSelect>
              )}
            />
            {/* two cards anyone can read at a glance: a switch of two
                short words at the end of a row was missed (owner,
                2026-11-30) */}
            <SendAs>
              <span id="pack-send-as">
                <Trans>What happens to these designs?</Trans>
              </span>
              <div role="radiogroup" aria-labelledby="pack-send-as">
                <button
                  type="button"
                  role="radio"
                  aria-checked={!publish()}
                  data-testid="pack-send-drafts"
                  disabled={!!sending()}
                  onClick={() => setPublish(false)}
                >
                  <Icon name="file-text" size={20} />
                  <span>
                    <strong>
                      <Trans>Keep as drafts</Trans>
                    </strong>
                    <small>
                      <Trans>
                        Only you see them. Publish them later from the studio.
                      </Trans>
                    </small>
                  </span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={publish()}
                  data-testid="pack-send-publish"
                  disabled={!!sending()}
                  onClick={() => setPublish(true)}
                >
                  <Icon name="paper-plane-tilt" size={20} />
                  <span>
                    <strong>
                      <Trans>Publish</Trans>
                    </strong>
                    <small>
                      <Trans>
                        For everyone to use. You confirm your rights below.
                      </Trans>
                    </small>
                  </span>
                </button>
              </div>
            </SendAs>
            <SettingsRow
              icon={<Icon name={unlimited() ? "crown" : "clock"} size={20} />}
              title={
                <Show
                  when={unlimited() || !props.perms.max_designs_per_day}
                  fallback={<Trans>Made today</Trans>}
                >
                  <Trans>Of your design limit</Trans>
                </Show>
              }
              control={() => (
                <Figure data-testid="pack-limit" dir="auto">
                  <bdi dir={unlimited() ? undefined : "ltr"}>{limitText()}</bdi>
                </Figure>
              )}
            />
          </SettingsSection>

          <Show when={failure()}>
            <Callout tone="error">{failure()!}</Callout>
          </Show>
          <Show when={cut()}>
            <Callout tone="warning">
              <Trans>Only the first {PACK_MAX_ITEMS} designs are listed.</Trans>
            </Callout>
          </Show>

          <Show when={rows.length}>
            <SettingsSection
              title={<Trans>Designs</Trans>}
              aside={
                <Head>
                  <Count>
                    {chosen().length + counts().sent} / {rows.length}
                  </Count>
                  <PickBox
                    data-testid="pack-all"
                    checked={allOn()}
                    indeterminate={someOn() && !allOn()}
                    disabled={!!sending()}
                    onChange={(event) => toggleAll(event.currentTarget.checked)}
                  >
                    <Trans>Select all</Trans>
                  </PickBox>
                </Head>
              }
            >
              <Grid role="list">
                <For each={rows}>
                  {(row, index) => (
                    <Card
                      role="listitem"
                      data-off={row.include ? undefined : ""}
                      data-bad={
                        row.include &&
                        problemOf(row) &&
                        problemOf(row) !== "converting"
                          ? ""
                          : undefined
                      }
                      data-sent={row.sent}
                    >
                      <Picture
                        role="button"
                        tabIndex={0}
                        aria-label={t`Preview ${row.name}`}
                        aria-pressed={shown()?.id === row.id}
                        data-looking={shown()?.id === row.id ? "" : undefined}
                        onClick={() => look(row)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            look(row);
                          }
                        }}
                      >
                        <Show
                          when={row.url}
                          fallback={<Icon name="image" size={24} />}
                        >
                          {(url) => (
                            <Show
                              when={!(row.flash?.over && row.flash.box)}
                              fallback={
                                <FlashSpot
                                  url={url()}
                                  width={row.width ?? 1}
                                  height={row.height ?? 1}
                                  flash={row.flash!}
                                />
                              }
                            >
                              <Show
                                when={row.video && row.video !== "ready"}
                                fallback={
                                  <img
                                    src={url()}
                                    alt=""
                                    loading="lazy"
                                    decoding="async"
                                  />
                                }
                              >
                                {/* plays while the pointer rests on it: a
                                  pack of hundreds never plays all at once */}
                                <video
                                  src={url()}
                                  muted
                                  loop
                                  playsinline
                                  preload="metadata"
                                  onPointerEnter={(event) =>
                                    void event.currentTarget
                                      .play()
                                      .catch(() => undefined)
                                  }
                                  onPointerLeave={(event) =>
                                    event.currentTarget.pause()
                                  }
                                />
                              </Show>
                            </Show>
                          )}
                        </Show>
                        <Look aria-hidden="true">
                          <Icon name="eye" size={16} />
                        </Look>
                        <Pick onClick={(event) => event.stopPropagation()}>
                          <PickBox
                            aria-label={t`Include ${row.name}`}
                            checked={row.include}
                            disabled={!!sending() || row.sent === "sent"}
                            onChange={(event) =>
                              setRows(
                                index(),
                                "include",
                                event.currentTarget.checked,
                              )
                            }
                          />
                        </Pick>
                      </Picture>
                      <input
                        class="name"
                        aria-label={t`Name`}
                        dir="auto"
                        maxLength={32}
                        value={row.name}
                        disabled={!!sending() || row.sent === "sent"}
                        onInput={(event) =>
                          setRows(index(), "name", event.currentTarget.value)
                        }
                      />
                      <FloatingSelect
                        aria-label={t`Type`}
                        value={kindOf(row)}
                        disabled={!!sending() || row.sent === "sent"}
                        onChange={(event) =>
                          setRows(
                            index(),
                            "kind",
                            event.currentTarget.value as CommunityKind,
                          )
                        }
                      >
                        <For each={kinds()}>
                          {(kind) => (
                            <MenuItem value={kind}>{kindWords(kind)}</MenuItem>
                          )}
                        </For>
                      </FloatingSelect>
                      <State>
                        <Switch
                          fallback={
                            <Show
                              when={row.include && problemOf(row)}
                              fallback={
                                <span>
                                  <Show
                                    when={row.width}
                                    fallback={<Trans>Ready</Trans>}
                                  >
                                    <bdi dir="ltr">
                                      {row.width} × {row.height}
                                    </bdi>
                                  </Show>
                                </span>
                              }
                            >
                              {(problem) => (
                                <span
                                  data-tone={
                                    problem() === "converting"
                                      ? undefined
                                      : "bad"
                                  }
                                >
                                  {problemWords(problem(), row)}
                                </span>
                              )}
                            </Show>
                          }
                        >
                          <Match when={row.sent === "waiting"}>
                            <span>
                              <Trans>Waiting</Trans>
                            </span>
                          </Match>
                          <Match when={row.sent === "sending"}>
                            <span>
                              <Trans>Sending…</Trans>
                            </span>
                          </Match>
                          <Match when={row.sent === "sent"}>
                            <span data-tone="sent">
                              <Icon name="check" size={14} />{" "}
                              <Trans>Sent</Trans>
                            </span>
                          </Match>
                          <Match when={row.sent === "limit"}>
                            <span data-tone="bad">
                              <Trans>Limit reached</Trans>
                            </span>
                          </Match>
                          <Match when={row.sent === "failed"}>
                            <span data-tone="bad" title={row.error}>
                              {row.error ?? t`Failed`}
                            </span>
                          </Match>
                        </Switch>
                      </State>
                    </Card>
                  )}
                </For>
              </Grid>
            </SettingsSection>
          </Show>

          <Show when={publish() && rows.length}>
            <SettingsSection title={<Trans>Rights</Trans>}>
              <SettingsRow
                title={<Trans>Did you make this work?</Trans>}
                control={(ids) => (
                  <Segmented
                    aria-labelledby={ids.labelId}
                    value={rights().own ?? ("" as "mine")}
                    onChange={(value) =>
                      setRights((now) => ({
                        ...now,
                        own: value,
                        others: value === "licensed" ? undefined : now.others,
                      }))
                    }
                    options={[
                      { value: "mine", label: t`Yes, I made it myself` },
                      {
                        value: "licensed",
                        label: t`I hold a licence to share it`,
                      },
                    ]}
                  />
                )}
              />
              <Show when={rights().own !== "licensed"}>
                <SettingsRow
                  title={<Trans>Does it include parts made by others?</Trans>}
                  control={(ids) => (
                    <Segmented
                      aria-labelledby={ids.labelId}
                      value={yesNo(rights().others) ?? ("" as "no")}
                      onChange={(value) =>
                        setRights((now) => ({
                          ...now,
                          others: value === "yes",
                        }))
                      }
                      options={[
                        { value: "no", label: t`No` },
                        { value: "yes", label: t`Yes` },
                      ]}
                    />
                  )}
                />
              </Show>
              <Show when={rights().own === "licensed" || rights().others}>
                <SettingsRow
                  title={<Trans>Source and licence</Trans>}
                  control={(ids) => (
                    <TextInput
                      aria-labelledby={ids.labelId}
                      maxLength={280}
                      value={rights().othersText}
                      onInput={(event) =>
                        setRights((now) => ({
                          ...now,
                          othersText: event.currentTarget.value,
                        }))
                      }
                    />
                  )}
                />
              </Show>
              <SettingsRow
                title={<Trans>Does it include parts made with AI tools?</Trans>}
                control={(ids) => (
                  <Segmented
                    aria-labelledby={ids.labelId}
                    value={yesNo(rights().ai) ?? ("" as "no")}
                    onChange={(value) =>
                      setRights((now) => ({ ...now, ai: value === "yes" }))
                    }
                    options={[
                      { value: "no", label: t`No` },
                      { value: "yes", label: t`Yes` },
                    ]}
                  />
                )}
              />
              <Show when={rights().ai}>
                <SettingsRow
                  title={<Trans>Which parts and which tool</Trans>}
                  control={(ids) => (
                    <TextInput
                      aria-labelledby={ids.labelId}
                      maxLength={280}
                      value={rights().aiText}
                      onInput={(event) =>
                        setRights((now) => ({
                          ...now,
                          aiText: event.currentTarget.value,
                        }))
                      }
                    />
                  )}
                />
              </Show>
              <Confirm>
                <PickBox
                  checked={rights().confirmed}
                  onChange={(event) =>
                    setRights((now) => ({
                      ...now,
                      confirmed: event.currentTarget.checked,
                    }))
                  }
                >
                  <Show
                    when={hasEffect()}
                    fallback={
                      <Trans>
                        I confirm this is true, the work shows no real person
                        without their consent, and I accept the{" "}
                        <a
                          href={CREATOR_TERMS_URL}
                          target="_blank"
                          rel="noreferrer noopener"
                          onClick={(event) => event.stopPropagation()}
                        >
                          Creator Terms
                        </a>{" "}
                        (version {CREATOR_TERMS_VERSION}).
                      </Trans>
                    }
                  >
                    <Trans>
                      I confirm this is true, the work shows no real person, and
                      I accept the{" "}
                      <a
                        href={CREATOR_TERMS_URL}
                        target="_blank"
                        rel="noreferrer noopener"
                        onClick={(event) => event.stopPropagation()}
                      >
                        Creator Terms
                      </a>{" "}
                      (version {CREATOR_TERMS_VERSION}).
                    </Trans>
                  </Show>
                </PickBox>
              </Confirm>
            </SettingsSection>
          </Show>
          {/* under everything, never over the designs */}
          <Bar style={{ position: "static" }}>
            <Summary role="status">
              <Show when={blocked() > 0}>
                <Plural
                  value={blocked()}
                  one="# needs fixing"
                  other="# need fixing"
                />
              </Show>
              <Show when={blocked() > 0 && over() > 0}>{" · "}</Show>
              <Show when={over() > 0}>
                <Plural
                  value={over()}
                  one="# over your limit"
                  other="# over your limit"
                />
              </Show>
              <Show when={finished()}>
                <Show when={blocked() > 0 || over() > 0}>{" · "}</Show>
                <Trans>
                  {counts().sent} sent, {counts().failed} failed
                </Trans>
              </Show>
            </Summary>
            <Actions>
              <Button
                variant="text"
                isDisabled={!!sending()}
                onPress={() => props.onBack()}
              >
                <Trans>Back</Trans>
              </Button>
              <Button
                variant="filled"
                data-testid="pack-send"
                isDisabled={
                  !!sending() ||
                  reading() ||
                  !going().length ||
                  (publish() && !promise())
                }
                onPress={() => void send()}
              >
                <Switch
                  fallback={
                    <Show
                      when={publish()}
                      fallback={
                        <Plural
                          value={going().length}
                          one="Save # draft"
                          other="Save # drafts"
                        />
                      }
                    >
                      <Plural
                        value={going().length}
                        one="Publish # design"
                        other="Publish # designs"
                      />
                    </Show>
                  }
                >
                  <Match when={sending()}>
                    <Trans>
                      Sending {underway().now} of {underway().of}…
                    </Trans>
                  </Match>
                </Switch>
              </Button>
            </Actions>
          </Bar>
        </Body>

        <Aside>
          <AsideTitle>
            <Trans>Preview</Trans>
          </AsideTitle>
          <Show
            when={shown()}
            fallback={
              <Empty>
                <Icon name="sparkle" size={28} />
                <span>
                  <Trans>Your designs show up here</Trans>
                </span>
              </Empty>
            }
          >
            {(row) => (
              <PreviewBox>
                <Show when={placesOf(row()).length > 1}>
                  <Places>
                    <Segmented
                      aria-label={t`Where it shows`}
                      value={placeOf(row())}
                      onChange={setPlace}
                      options={placesOf(row()).map((id) => ({
                        value: id,
                        label: placeWords(id),
                      }))}
                    />
                  </Places>
                </Show>
                {/* a fresh try for each design and place: one that failed
                    does not keep the others from showing */}
                <Show
                  when={row().url && `${row().url}|${placeOf(row())}`}
                  keyed
                >
                  {(_key) => (
                    <ErrorBoundary
                      fallback={(error: unknown) => {
                        console.warn("Pack preview failed", error);
                        return (
                          <Empty>
                            <img src={row().url} alt="" class="art" />
                          </Empty>
                        );
                      }}
                    >
                      <LivePreview
                        kind={kindOf(row())}
                        url={row().url!}
                        video={!!row().video && row().video !== "ready"}
                        place={placeOf(row())}
                        ground="dark"
                        avatar={props.avatar}
                        name={props.name}
                      />
                    </ErrorBoundary>
                  )}
                </Show>
                <Caption>
                  <strong dir="auto">{row().name || "—"}</strong>
                  <span>{kindWords(kindOf(row()))}</span>
                </Caption>
              </PreviewBox>
            )}
          </Show>
        </Aside>
      </Layout>
    </Page>
  );
}

/** the settings Profile page: sections on the start side, the preview beside */
const Layout = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) 380px",
    gap: "32px",
    alignItems: "start",
  },
});

const Aside = styled("aside", {
  base: {
    position: "sticky",
    insetBlockStart: "16px",
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    minWidth: 0,
  },
});

const AsideTitle = styled("h2", {
  base: {
    margin: 0,
    paddingInline: "2px",
    fontSize: "13px",
    lineHeight: "20px",
    fontWeight: 600,
    color: "var(--z-fg-secondary)",
  },
});

const PreviewBox = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    borderRadius: "var(--z-box-radius)",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
    boxShadow: "var(--z-box-shadow)",
    // the preview's own stage fits the column
    "& [data-testid='studio-preview']": {
      minHeight: "360px",
      padding: "32px 16px",
    },
  },
});

const Places = styled("div", {
  base: {
    display: "flex",
    justifyContent: "center",
    padding: "12px",
    borderBlockEnd: "1px solid var(--z-border-subtle)",
  },
});

const Caption = styled("div", {
  base: {
    display: "flex",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: "12px",
    padding: "12px 16px",
    borderBlockStart: "1px solid var(--z-border-subtle)",
    fontSize: "13px",
    color: "var(--z-fg-muted)",
    "& strong": {
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      fontSize: "14px",
      color: "var(--z-fg-primary)",
    },
  },
});

const Empty = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "12px",
    minHeight: "360px",
    padding: "24px",
    borderRadius: "var(--z-box-radius)",
    border: "var(--z-box-border)",
    background:
      "radial-gradient(120% 80% at 50% 0%, color-mix(in srgb, var(--z-accent-fill) 12%, transparent), transparent 70%), var(--z-box-bg)",
    color: "var(--z-fg-muted)",
    fontSize: "14px",
    "--z-icon-color": "var(--z-accent-text)",
    "& .art": { maxWidth: "70%", maxHeight: "300px", objectFit: "contain" },
  },
});

const Body = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "24px",
    minWidth: 0,
    width: "100%",
    borderRadius: "var(--z-box-radius)",
    outline: "2px dashed transparent",
    outlineOffset: "8px",
    transition: "outline-color 120ms",
    "&[data-over]": { outlineColor: "var(--z-focus)" },
  },
});

const Figure = styled("span", {
  base: {
    fontSize: "14px",
    fontWeight: 600,
    fontVariantNumeric: "tabular-nums",
    color: "var(--z-fg-primary)",
  },
});

const Head = styled("div", {
  base: { display: "flex", alignItems: "center", gap: "16px" },
});

const TextInput = styled("input", {
  base: {
    width: "260px",
    height: "36px",
    paddingInline: "10px",
    borderRadius: "var(--z-radius-sm, 8px)",
    border: "1px solid var(--z-border-subtle)",
    background: "var(--z-bg-raised)",
    color: "var(--z-fg-primary)",
    font: "inherit",
    fontSize: "14px",
    _focusVisible: { outline: "2px solid var(--z-focus)" },
  },
});

const Confirm = styled("div", {
  base: {
    padding: "14px 16px",
    borderBlockStart: "1px solid var(--z-border-subtle)",
    fontSize: "14px",
  },
});

const Count = styled("span", {
  base: {
    fontSize: "13px",
    color: "var(--z-fg-muted)",
    fontVariantNumeric: "tabular-nums",
  },
});

const Grid = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(168px, 1fr))",
    gap: "12px",
    padding: "16px",
  },
});

const Card = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    minWidth: 0,
    padding: "8px",
    borderRadius: "var(--z-radius, 10px)",
    border: "1px solid var(--z-border-subtle)",
    background: "var(--z-bg-raised)",
    transition: "opacity 120ms, border-color 120ms",
    // a pack of hundreds: the cards far off screen are not drawn at all
    // (their moving pictures stop too); each keeps the size it had
    contentVisibility: "auto",
    containIntrinsicSize: "auto 280px",
    "&[data-off]": { opacity: 0.45 },
    "&[data-bad]": { borderColor: "var(--z-danger)" },
    "&[data-sent='sent']": { borderColor: "var(--z-status-success)" },
    "& .name": {
      width: "100%",
      height: "32px",
      paddingInline: "8px",
      borderRadius: "var(--z-radius-sm, 8px)",
      border: "1px solid var(--z-border-subtle)",
      background: "var(--z-bg-sidebar)",
      color: "var(--z-fg-primary)",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 600,
      minWidth: 0,
      _focusVisible: { outline: "2px solid var(--z-focus)" },
    },
    "& > button, & > div > button": { width: "100%" },
  },
});

/** Drafts or published, as two cards with what each one means */
const SendAs = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    padding: "14px 16px 16px",
    "& > span": {
      fontSize: "14px",
      fontWeight: 600,
      color: "var(--z-fg-primary)",
    },
    "& > div": {
      display: "grid",
      gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
      gap: "8px",
    },
    "& button": {
      display: "flex",
      alignItems: "flex-start",
      gap: "12px",
      minWidth: 0,
      padding: "12px 14px",
      borderRadius: "var(--z-radius, 10px)",
      border: "1px solid var(--z-border-subtle)",
      background: "var(--z-bg-sidebar)",
      color: "var(--z-fg-primary)",
      font: "inherit",
      textAlign: "start",
      cursor: "pointer",
      "--z-icon-color": "var(--z-fg-muted)",
      transition: "border-color 120ms, background-color 120ms",
      _hover: { borderColor: "var(--z-border-strong, var(--z-fg-muted))" },
      _focusVisible: {
        outline: "2px solid var(--z-focus)",
        outlineOffset: "2px",
      },
      _disabled: { opacity: 0.5, cursor: "not-allowed" },
      _phone: { minHeight: "56px" },
    },
    "& button[aria-checked='true']": {
      borderColor: "var(--z-accent-fill)",
      background:
        "color-mix(in srgb, var(--z-accent-fill) 12%, var(--z-bg-sidebar))",
      "--z-icon-color": "var(--z-accent-fill)",
    },
    "& button > span": {
      display: "flex",
      flexDirection: "column",
      gap: "2px",
      minWidth: 0,
    },
    "& strong": { fontSize: "14px", lineHeight: "20px", fontWeight: 700 },
    "& small": {
      fontSize: "13px",
      lineHeight: "18px",
      color: "var(--z-fg-secondary)",
    },
  },
});

const Picture = styled("div", {
  base: {
    position: "relative",
    display: "grid",
    placeItems: "center",
    aspectRatio: "1",
    borderRadius: "var(--z-radius-sm, 8px)",
    overflow: "hidden",
    cursor: "pointer",
    color: "var(--z-fg-muted)",
    outline: "2px solid transparent",
    outlineOffset: "-2px",
    transition: "outline-color 120ms",
    "&[data-looking]": { outlineColor: "var(--z-accent-fill)" },
    _focusVisible: { outlineColor: "var(--z-focus)" },
    // a checkerboard shows what is transparent
    backgroundColor: "var(--z-bg-sidebar)",
    backgroundImage:
      "conic-gradient(color-mix(in srgb, var(--z-fg-primary) 6%, transparent) 25%, transparent 0 50%, color-mix(in srgb, var(--z-fg-primary) 6%, transparent) 0 75%, transparent 0)",
    backgroundSize: "16px 16px",
    "& img, & video": {
      maxWidth: "100%",
      maxHeight: "100%",
      objectFit: "contain",
    },
  },
});

/** shown on hover and on the design in the preview: it opens there */
const Look = styled("span", {
  base: {
    position: "absolute",
    insetBlockStart: "6px",
    insetInlineEnd: "6px",
    display: "grid",
    placeItems: "center",
    width: "28px",
    height: "28px",
    borderRadius: "999px",
    background: "color-mix(in srgb, #000 55%, transparent)",
    color: "#fff",
    opacity: 0,
    transition: "opacity 120ms",
    "--z-icon-color": "currentColor",
    "[role='button']:hover > &, [role='button']:focus-visible > &, [data-looking] > &":
      { opacity: 1 },
    // touch: the tile shows it opens a preview
    "@media (hover: none)": { opacity: 1 },
  },
});

const Pick = styled("div", {
  base: {
    position: "absolute",
    insetBlockStart: "6px",
    insetInlineStart: "6px",
  },
});

const State = styled("div", {
  base: {
    minHeight: "18px",
    fontSize: "12px",
    lineHeight: "18px",
    color: "var(--z-fg-muted)",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    "& [data-tone='bad']": { color: "var(--z-danger)" },
    "& [data-tone='sent']": {
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      color: "var(--z-status-success)",
      "--z-icon-color": "currentColor",
    },
  },
});

const Summary = styled("span", {
  base: { fontSize: "13px", color: "var(--z-fg-muted)" },
});
