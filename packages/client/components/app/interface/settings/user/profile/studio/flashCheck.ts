import type { CommunityKind } from "../communityApi";

/**
 * The media server's flash check (autumn `effects.rs`), run in the studio
 * before a file is sent, so a creator learns where and when their art
 * flashes and by how much, not only that it was refused (owner, 2026-11-29).
 * It is the same for everyone, whatever their rank: it keeps people with
 * photosensitive epilepsy safe (WCAG 2.3.1, three flashes a second).
 *
 * Keep it in step with the server: the grids, the limits, how a frame is
 * laid over black and over white, what counts as a flash.
 */

/** Where a file is tested: the grid for the largest size it is shown at */
export type Stage = { columns: number; rows: number; cell: number };

/** An effect on a profile: 450 x 800 */
export const PROFILE: Stage = { columns: 45, rows: 80, cell: 10 };
/** A decoration on the largest avatar: 312 x 312 */
export const AVATAR: Stage = { columns: 39, rows: 39, cell: 8 };
/** A nameplate across the Designs wall: 1600 x 300 */
export const NAMEPLATE: Stage = { columns: 160, rows: 30, cell: 10 };
/** A profile frame round the full profile: about 541 x 690 */
export const FRAME: Stage = { columns: 54, rows: 69, cell: 10 };

/** A quarter of the 341 x 256 CSS px safe area */
export const FLASH_AREA_PX = 21_824;
export const FLASH_LIMIT_PER_SECOND = 3;
/** A file that loops plays at least this long in the test, and twice */
const LOOP_TEST_MS = 2_000;
/** Browsers show a frame of 10 ms or less for this long */
const SHORT_FRAME_SHOWN_MS = 100;

/** The grid a design of this kind and size is tested on */
export function stageOf(kind: CommunityKind, width: number, height: number) {
  if (kind === "effects") return PROFILE;
  if (width === 800 && height === 1020) return FRAME;
  return width >= height * 2 ? NAMEPLATE : AVATAR;
}

type Sample = { luminance: number; red: number };

const channel = (value: number) =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;

function sampleOf(r: number, g: number, b: number): Sample {
  const total = r + g + b;
  const redness = total > 0 ? r / total : 0;
  return {
    luminance: 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b),
    // saturated red: at least 80% of the colour is red
    red: redness >= 0.8 ? Math.max(0, r - g - b) * 320 : 0,
  };
}

/** When the picture changed direction, by a step large enough to count */
function changes(
  samples: Sample[],
  value: (sample: Sample) => number,
  opposing: (a: number, b: number) => boolean,
) {
  const found: [number, number][] = [];
  let anchor = value(samples[0]);
  for (let frame = 1; frame < samples.length; frame++) {
    const current = value(samples[frame]);
    if (opposing(anchor, current)) {
      found.push([frame, Math.sign(current - anchor)]);
      anchor = current;
    } else if (
      found.length &&
      Math.sign(current - anchor) === found[found.length - 1][1]
    ) {
      // still moving the same way: the extreme, not a new change
      anchor = current;
    }
  }
  return found;
}

/**
 * Most flashes in any one second, and the span of the seconds over the
 * limit: from the start of the first to the end of the last
 */
export function mostInASecond(list: [number, number][], times: number[]) {
  // a flash needs two opposing changes
  const flashes: number[] = [];
  let index = 1;
  while (index < list.length) {
    if (list[index][1] !== list[index - 1][1]) {
      flashes.push(times[list[index][0]]);
      index++;
    }
    index++;
  }
  let most = 0;
  let first = Infinity;
  let last = -Infinity;
  // the flashes come in time order: the ones in [start, start + 1 s) are a
  // window that only moves forward (it was a count of all of them for each
  // one, which made a long moving file take seconds per file)
  let end = 0;
  for (let at = 0; at < flashes.length; at++) {
    const start = flashes[at];
    if (end < at) end = at;
    while (end < flashes.length && flashes[end] < start + 1000) end++;
    // a flash at the same time as the one before is in this window too
    let back = at;
    while (back > 0 && flashes[back - 1] >= start) back--;
    const count = end - back;
    most = Math.max(most, count);
    if (count > FLASH_LIMIT_PER_SECOND) {
      first = Math.min(first, start);
      last = Math.max(last, start + 1000);
    }
  }
  return { most, first, last };
}

function flashesPerSecond(samples: Sample[], times: number[]) {
  const general = mostInASecond(
    changes(
      samples,
      (s) => s.luminance,
      (a, b) => Math.max(a, b) - Math.min(a, b) >= 0.1 && Math.min(a, b) < 0.8,
    ),
    times,
  );
  const red = mostInASecond(
    changes(
      samples,
      (s) => s.red,
      (a, b) => Math.abs(a - b) > 20,
    ),
    times,
  );
  return general.most >= red.most ? general : red;
}

/** One frame reduced to the grid, laid over black and over white */
export type ReducedFrame = { black: Sample[]; white: Sample[] };

/** Reduce one RGBA frame to the test grid, as the server does */
export function reduceFrame(
  pixels: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  stage: Stage,
): ReducedFrame {
  const cells = stage.columns * stage.rows;
  const colour = new Float64Array(cells * 3);
  const alpha = new Float64Array(cells);
  const count = new Float64Array(cells);
  // a file with fewer pixels than the grid is scaled up by every client
  const w = Math.max(width, stage.columns);
  const h = Math.max(height, stage.rows);
  for (let y = 0; y < h; y++) {
    const sy = Math.floor((y * height) / h);
    const row = Math.floor((y * stage.rows) / h) * stage.columns;
    for (let x = 0; x < w; x++) {
      const sx = Math.floor((x * width) / w);
      const cell = row + Math.floor((x * stage.columns) / w);
      const at = (sy * width + sx) * 4;
      const a = pixels[at + 3] / 255;
      colour[cell * 3] += (a * pixels[at]) / 255;
      colour[cell * 3 + 1] += (a * pixels[at + 1]) / 255;
      colour[cell * 3 + 2] += (a * pixels[at + 2]) / 255;
      alpha[cell] += a;
      count[cell] += 1;
    }
  }
  const over = (backdrop: number) =>
    Array.from({ length: cells }, (_, cell) => {
      const n = Math.max(1, count[cell]);
      const rest = (n - alpha[cell]) * backdrop;
      return sampleOf(
        (colour[cell * 3] + rest) / n,
        (colour[cell * 3 + 1] + rest) / n,
        (colour[cell * 3 + 2] + rest) / n,
      );
    });
  return { black: over(0), white: over(1) };
}

/** What the check found */
export type FlashResult = {
  /** largest area over the limit, over black or white, in CSS px */
  area: number;
  limit: number;
  /** refused by the server */
  over: boolean;
  /** how far over (or under) the limit, in percent of it */
  percent: number;
  /** where the flashing cells are, by thirds of the picture */
  region: "top" | "middle" | "bottom" | "everywhere";
  /** the seconds it flashes in, from the start of a play */
  from: number;
  to: number;
  /** on a light page (white) or a dark one (black) */
  backdrop: "light" | "dark";
  /**
   * The box round every flashing cell, as shares of the picture (0 to 1
   * from its top left corner): what the studio marks on the art
   */
  box?: { x: number; y: number; width: number; height: number };
};

/**
 * The flash check of reduced frames. `delays` in ms; `once` for a file that
 * plays once (an effect), else it plays at least twice and 2 s, as a loop.
 */
export function flashResult(
  frames: ReducedFrame[],
  delays: number[],
  once: boolean,
  stage: Stage,
): FlashResult | undefined {
  if (frames.length < 2) return undefined;
  const cells = stage.columns * stage.rows;
  // an overlay appears from nothing and vanishes into nothing, which counts
  const nothing = reduceFrame(new Uint8ClampedArray(4), 1, 1, stage);
  const shown = delays.map((delay) =>
    delay <= 10 ? SHORT_FRAME_SHOWN_MS : delay,
  );
  const order = [-1];
  const times = [0];
  let clock = 0;
  for (let passes = 1; ; passes++) {
    shown.forEach((delay, frame) => {
      order.push(frame);
      times.push(clock);
      clock += delay;
    });
    if (once || (passes >= 2 && clock >= LOOP_TEST_MS)) break;
  }
  order.push(-1);
  times.push(clock);
  const playLength = shown.reduce((sum, delay) => sum + delay, 0);

  let best: FlashResult | undefined;
  for (const backdrop of ["black", "white"] as const) {
    const failing: { cell: number; first: number; last: number }[] = [];
    for (let cell = 0; cell < cells; cell++) {
      const samples = order.map((frame) =>
        frame < 0 ? nothing[backdrop][cell] : frames[frame][backdrop][cell],
      );
      const { most, first, last } = flashesPerSecond(samples, times);
      if (most > FLASH_LIMIT_PER_SECOND) failing.push({ cell, first, last });
    }
    const area = failing.length * stage.cell * stage.cell;
    if (best && area <= best.area) continue;
    const rows = failing.map(({ cell }) => Math.floor(cell / stage.columns));
    const third = (row: number) =>
      Math.min(2, Math.floor((row * 3) / stage.rows));
    const thirds = new Set(rows.map(third));
    // within one play of the file (a loop repeats it)
    const inPlay = (time: number) => (playLength ? time % playLength : time);
    // to a tenth of a second: "1.2 to 2.5 s" finds the moment in an editor
    const tenths = (ms: number, round: (n: number) => number) =>
      round(ms / 100) / 10;
    const from = failing.length
      ? tenths(
          Math.min(...failing.map(({ first }) => inPlay(first))),
          Math.floor,
        )
      : 0;
    const to = failing.length
      ? tenths(
          Math.min(
            playLength || Infinity,
            Math.max(...failing.map(({ last }) => last)),
          ),
          Math.ceil,
        )
      : 0;
    let box: FlashResult["box"];
    if (failing.length) {
      let left = Infinity;
      let top = Infinity;
      let right = -Infinity;
      let bottom = -Infinity;
      for (const { cell } of failing) {
        const column = cell % stage.columns;
        const row = Math.floor(cell / stage.columns);
        left = Math.min(left, column);
        right = Math.max(right, column + 1);
        top = Math.min(top, row);
        bottom = Math.max(bottom, row + 1);
      }
      box = {
        x: left / stage.columns,
        y: top / stage.rows,
        width: (right - left) / stage.columns,
        height: (bottom - top) / stage.rows,
      };
    }
    best = {
      area,
      limit: FLASH_AREA_PX,
      over: area >= FLASH_AREA_PX,
      percent: Math.round((area / FLASH_AREA_PX - 1) * 100),
      region:
        thirds.size !== 1
          ? thirds.has(0) && !thirds.has(2)
            ? "top"
            : thirds.has(2) && !thirds.has(0)
              ? "bottom"
              : "everywhere"
          : (["top", "middle", "bottom"] as const)[[...thirds][0]],
      from,
      to: Math.max(to, Math.round((from + 0.1) * 10) / 10),
      backdrop: backdrop === "white" ? "light" : "dark",
      box,
    };
  }
  return best;
}

/** The part of WebCodecs' `ImageDecoder` used here */
type Decoder = {
  completed: Promise<void>;
  tracks: {
    ready: Promise<void>;
    selectedTrack: { frameCount: number; repetitionCount: number } | null;
  };
  decode(options: { frameIndex: number }): Promise<{
    image: CanvasImageSource & {
      close(): void;
      duration: number | null;
      displayWidth: number;
      displayHeight: number;
    };
  }>;
  close(): void;
};
type DecoderClass = {
  new (init: { data: ArrayBuffer; type: string }): Decoder;
  isTypeSupported(type: string): Promise<boolean>;
};

/** Most frames read, as the server's own limit for designs */
const MOST_FRAMES = 1000;

/**
 * Run the flash check on a moving file in the browser. Undefined where it
 * can't run (no `ImageDecoder`, a still or unreadable file): the server
 * checks every file on upload all the same.
 */
export async function checkFlashing(
  bytes: ArrayBuffer,
  type: string,
  kind: CommunityKind,
): Promise<FlashResult | undefined> {
  const ImageDecoder = (globalThis as { ImageDecoder?: DecoderClass })
    .ImageDecoder;
  const format = type === "image/apng" ? "image/png" : type;
  if (!ImageDecoder || !(await ImageDecoder.isTypeSupported(format)))
    return undefined;
  const decoder = new ImageDecoder({ data: bytes, type: format });
  try {
    await decoder.completed;
    await decoder.tracks.ready;
    const track = decoder.tracks.selectedTrack;
    const count = Math.min(track?.frameCount ?? 1, MOST_FRAMES);
    if (count < 2) return undefined;
    const frames: ReducedFrame[] = [];
    const delays: number[] = [];
    let canvas: OffscreenCanvas | undefined;
    let context: OffscreenCanvasRenderingContext2D | null = null;
    let stage: Stage | undefined;
    for (let frameIndex = 0; frameIndex < count; frameIndex++) {
      const { image } = await decoder.decode({ frameIndex });
      const width = image.displayWidth;
      const height = image.displayHeight;
      if (!canvas) {
        canvas = new OffscreenCanvas(width, height);
        context = canvas.getContext("2d", { willReadFrequently: true });
        stage = stageOf(kind, width, height);
      }
      if (!context || !stage) return undefined;
      context.clearRect(0, 0, width, height);
      context.drawImage(image, 0, 0);
      const { data } = context.getImageData(0, 0, width, height);
      frames.push(reduceFrame(data, width, height, stage));
      delays.push((image.duration ?? 0) / 1000);
      image.close();
    }
    // a repetition count of 0 plays the file once
    return flashResult(frames, delays, track?.repetitionCount === 0, stage!);
  } catch {
    return undefined;
  } finally {
    decoder.close();
  }
}
