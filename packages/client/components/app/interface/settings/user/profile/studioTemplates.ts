import type { CommunityKind } from "./communityApi";

/** The image size a nameplate is made at */
export const PLATE_WIDTH = 1024;
export const PLATE_HEIGHT = 192;

/**
 * The member list, measured in the browser: the same at every window width
 * and in both directions. `nameplateLayer` in MemberSidebar.tsx is the layer;
 * e2e/stack-runner/creator-templates.mjs fails when these stop matching.
 */
const ROW = {
  width: 243,
  height: 44,
  avatar: 32,
  avatarInset: 8,
  nameInset: 48,
  /** the name's line, centred in the row */
  nameHeight: 18,
};

/**
 * The member list's own fade (`--z-plate-fade` in decorations.css), as
 * shares of the plate's width and how much of the art shows there: barely
 * there under the avatar and the name, then faster, whole from the middle
 * of the row. Keep it in step with the CSS (the template used an older fade
 * and showed art as seen where it was still faint; owner, 2026-11-30).
 */
const FADE: readonly [number, number][] = [
  [0, 0.02],
  [0.0625, 0.02],
  [0.125, 0.04],
  [0.1875, 0.08],
  [0.25, 0.15],
  [0.3125, 0.27],
  [0.375, 0.45],
  [0.4375, 0.7],
  [0.5, 1],
];
/** Where the art is seen whole, from the avatar's side */
const FADE_FULL = 0.5;
/** Where it is seen at least half */
const FADE_HALF = 0.4;

/** A name of about eight letters, to draw the outline with */
const SAMPLE_NAME = 54;

export type PlateDirection = "ltr" | "rtl";

/**
 * How much of a nameplate shows at this distance across the image, 0 to 1.
 * Right to left the whole plate is turned over (decorations.css), its fade
 * with it: across the file itself it is the same in both directions, so one
 * file works in every language.
 */
export function plateVisibility(x: number, _direction: PlateDirection = "ltr") {
  const across = Math.min(1, Math.max(0, x / PLATE_WIDTH));
  if (across >= FADE_FULL) return 1;
  for (let i = 1; i < FADE.length; i++) {
    const [to, end] = FADE[i];
    if (across <= to) {
      const [from, start] = FADE[i - 1];
      return start + ((across - from) / (to - from)) * (end - start);
    }
  }
  return 1;
}

/**
 * The member row laid over the image, in image pixels. The plate fills the
 * row's box and the art is stretched to it (`100% 100%`), so the whole image
 * is seen: nothing is cut at the top, the bottom or the sides. Across, the
 * image is scaled by the row's width; up and down, by its height.
 */
export function plateGuide() {
  const scale = PLATE_WIDTH / ROW.width;
  const scaleY = PLATE_HEIGHT / ROW.height;
  const crop = 0;
  const middle = PLATE_HEIGHT / 2;
  const radius = (ROW.avatar * scale) / 2;
  const avatar = (ROW.avatarInset + ROW.avatar / 2) * scale;
  const nameStart = ROW.nameInset * scale;
  const nameWidth = SAMPLE_NAME * scale;
  return {
    scale,
    crop,
    top: crop,
    bottom: PLATE_HEIGHT - crop,
    middle,
    radius,
    avatar: { ltr: avatar, rtl: PLATE_WIDTH - avatar },
    name: {
      ltr: { from: nameStart, to: nameStart + nameWidth },
      rtl: {
        from: PLATE_WIDTH - nameStart - nameWidth,
        to: PLATE_WIDTH - nameStart,
      },
      height: ROW.nameHeight * scaleY,
    },
    /**
     * fully seen from here on; right to left the file is turned over whole,
     * so this is the same place on the file in every language
     */
    full: { ltr: FADE_FULL * PLATE_WIDTH, rtl: FADE_FULL * PLATE_WIDTH },
    /** seen at least half from here on */
    half: FADE_HALF * PLATE_WIDTH,
  };
}

/** The guide marks in the studio, as shares of the image */
export function plateMarks() {
  const guide = plateGuide();
  const percent = (value: number, of: number) =>
    `${((value / of) * 100).toFixed(2)}%`;
  return {
    crop: percent(guide.crop, PLATE_HEIGHT),
    avatarInset: percent(guide.avatar.ltr - guide.radius, PLATE_WIDTH),
    avatarSize: percent(guide.radius * 2, PLATE_WIDTH),
    nameInset: percent(guide.name.ltr.from, PLATE_WIDTH),
    nameSize: percent(guide.name.ltr.to - guide.name.ltr.from, PLATE_WIDTH),
    nameEdge: percent(guide.middle - guide.name.height / 2, PLATE_HEIGHT),
  };
}

/** The art is half as wide again as the avatar and centred on it */
export const DECORATION_SIZE = 1024;
export const decorationAvatarRadius = () => DECORATION_SIZE / 1.5 / 2;

export type TemplateWords = {
  avatar: string;
  keepClear: string;
  around: string;
  name: string;
  cropped: string;
  fullFromHere: string;
  /** a nameplate is mirrored right to left */
  mirrored: string;
  effectText: string;
  effectRules: string;
  /** an effect's ends: a shorter profile cuts them */
  effectCut: string;
  /** where the avatar is in right-to-left languages */
  effectMirror: string;
};

const FONT = `"IBM Plex Sans Variable", "IBM Plex Sans Arabic", "Noto Sans Arabic", "Segoe UI", Tahoma, sans-serif`;
const font = (size: number) => `600 ${size}px ${FONT}`;

const INK = "rgba(255, 255, 255, 0.92)";
const LINE = "rgba(255, 255, 255, 0.72)";

/** A line of text, smaller rather than past `room` */
function write(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  align: CanvasTextAlign,
  size: number,
  room: number,
) {
  ctx.textAlign = align;
  ctx.font = font(size);
  const width = ctx.measureText(text).width;
  if (width > room) ctx.font = font(Math.floor((size * room) / width));
  ctx.fillStyle = INK;
  ctx.fillText(text, x, y);
}

function hatch(ctx: CanvasRenderingContext2D, top: number, bottom: number) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, top, PLATE_WIDTH, bottom - top);
  ctx.clip();
  ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
  ctx.fillRect(0, top, PLATE_WIDTH, bottom - top);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
  ctx.lineWidth = 2;
  for (let x = -bottom; x < PLATE_WIDTH + bottom; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, bottom);
    ctx.lineTo(x + bottom - top, top);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * The nameplate template, one for every language: the avatar and the name
 * at the start, the art coming in towards the end. Right to left the whole
 * plate is mirrored (decorations.css), so the same file works there. The
 * brighter the pink, the more of the art shows.
 */
export function drawPlateTemplate(
  ctx: CanvasRenderingContext2D,
  words: TemplateWords,
) {
  const guide = plateGuide();
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#171925";
  ctx.fillRect(0, 0, PLATE_WIDTH, PLATE_HEIGHT);

  for (let x = 0; x < PLATE_WIDTH; x += 4) {
    ctx.fillStyle = `rgba(224, 25, 95, ${plateVisibility(x, "ltr") * 0.6})`;
    ctx.fillRect(x, guide.top, 4, guide.bottom - guide.top);
  }

  hatch(ctx, 0, guide.top);
  hatch(ctx, guide.bottom, PLATE_HEIGHT);
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 2;
  ctx.setLineDash([]);
  for (const y of [guide.top, guide.bottom]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(PLATE_WIDTH, y);
    ctx.stroke();
  }

  // where the art is seen whole
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(guide.full.ltr, guide.top);
  ctx.lineTo(guide.full.ltr, guide.bottom);
  ctx.stroke();

  ctx.setLineDash([12, 8]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.arc(guide.avatar.ltr, guide.middle, guide.radius, 0, Math.PI * 2);
  ctx.stroke();
  const nameTop = guide.middle - guide.name.height / 2;
  const { from, to } = guide.name.ltr;
  ctx.strokeRect(from, nameTop, to - from, guide.name.height);
  ctx.setLineDash([]);

  // nothing is cut at the top or the bottom: no "cropped" band to name
  if (guide.crop > 0) {
    write(ctx, words.cropped, PLATE_WIDTH / 2, 9, "center", 12, 300);
    write(
      ctx,
      words.cropped,
      PLATE_WIDTH / 2,
      PLATE_HEIGHT - 8,
      "center",
      12,
      300,
    );
  }
  write(
    ctx,
    words.avatar,
    guide.avatar.ltr,
    guide.middle,
    "center",
    18,
    guide.radius * 1.7,
  );
  write(
    ctx,
    words.name,
    (from + to) / 2,
    guide.middle,
    "center",
    22,
    to - from,
  );
  const room = PLATE_WIDTH - guide.full.ltr - 16;
  write(
    ctx,
    words.fullFromHere,
    guide.full.ltr + 8,
    guide.top + 14,
    "left",
    15,
    room,
  );
  write(
    ctx,
    words.mirrored,
    guide.full.ltr + 8,
    guide.bottom - 14,
    "left",
    14,
    room,
  );
}

/** The decoration template: where the avatar sits under the art */
export function drawDecorationTemplate(
  ctx: CanvasRenderingContext2D,
  words: TemplateWords,
) {
  const centre = DECORATION_SIZE / 2;
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(224, 25, 95, 0.18)";
  ctx.beginPath();
  ctx.arc(centre, centre, decorationAvatarRadius(), 0, Math.PI * 2);
  ctx.fill();
  ctx.setLineDash([16, 12]);
  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(224, 25, 95, 0.9)";
  ctx.stroke();
  ctx.strokeStyle = "rgba(255, 91, 168, 0.8)";
  ctx.strokeRect(2, 2, DECORATION_SIZE - 4, DECORATION_SIZE - 4);
  ctx.setLineDash([]);

  // a transparent image: words need their own ground on a white editor
  const label = (text: string, y: number) => {
    ctx.font = font(28);
    const width = ctx.measureText(text).width;
    ctx.fillStyle = "rgba(13, 14, 22, 0.8)";
    ctx.fillRect(centre - width / 2 - 16, y - 24, width + 32, 48);
    write(ctx, text, centre, y, "center", 28, 960);
  };
  label(words.keepClear, centre);
  label(words.around, 60);
}

/** Size of an effect's picture: the shape of a profile */
export const EFFECT_WIDTH = 576;
export const EFFECT_HEIGHT = 1024;

/**
 * Where a profile's parts sit under an effect, as shares of the picture.
 *
 * Measured on the profile card (UserCard: 360 px wide, at most 640 tall,
 * which is 9 by 16 exactly), where an effect covers the card whole
 * (`object-fit: cover`, ProfileEffect): banner 120 px, the 80 px avatar 17 px
 * in from the start side on the banner's lower edge, the name under it. The
 * template drew the avatar in the middle, larger, and the text lower
 * (owner, 2026-11-30: the effect template was wrong).
 *
 * A shorter profile is a shorter card: the effect is cut equally at the top
 * and the bottom (a usual card of about 480 px loses an eighth at each end).
 * Right to left the card is mirrored, the effect is not: the avatar is at
 * the other side.
 */
export function effectMarks() {
  return {
    /** the banner, from the top */
    banner: 120 / 640,
    /** the avatar's centre, from the start side and from the top */
    avatarX: 61 / 360,
    avatarY: 121 / 640,
    avatarSize: 80 / 360,
    /** the name and the profile's words under it */
    nameFrom: 169 / 640,
    textFrom: 220 / 640,
    textTo: 0.8,
    /** what a usual, shorter profile shows less of, at each end */
    cut: 0.125,
  };
}

/** The shape of a profile, with what must stay readable under the effect */
function drawEffectTemplate(
  ctx: CanvasRenderingContext2D,
  words: TemplateWords,
) {
  const marks = effectMarks();
  const width = EFFECT_WIDTH;
  const height = EFFECT_HEIGHT;
  ctx.textBaseline = "middle";

  // the ends a shorter profile does not show
  const cut = height * marks.cut;
  ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
  ctx.fillRect(0, 0, width, cut);
  ctx.fillRect(0, height - cut, width, cut);

  ctx.strokeStyle = "rgba(255, 255, 255, 0.6)";
  ctx.lineWidth = 2;
  ctx.setLineDash([12, 8]);
  ctx.strokeRect(1, 1, width - 2, height - 2);
  for (const y of [cut, height - cut]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // the banner
  ctx.fillStyle = "rgba(224, 25, 95, 0.12)";
  ctx.fillRect(0, 0, width, height * marks.banner);
  ctx.strokeStyle = "rgba(224, 25, 95, 0.8)";
  ctx.beginPath();
  ctx.moveTo(0, height * marks.banner);
  ctx.lineTo(width, height * marks.banner);
  ctx.stroke();

  // the avatar on the start side, and where it is right to left
  const radius = (width * marks.avatarSize) / 2;
  const avatarY = height * marks.avatarY;
  const start = width * marks.avatarX;
  ctx.setLineDash([]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
  ctx.fillStyle = "rgba(13, 14, 22, 0.75)";
  ctx.beginPath();
  ctx.arc(start, avatarY, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([6, 6]);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
  ctx.beginPath();
  ctx.arc(width - start, avatarY, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // the name and the profile's words: keep them readable
  const nameTop = height * marks.nameFrom;
  ctx.fillStyle = "rgba(13, 14, 22, 0.75)";
  ctx.fillRect(16, nameTop, width * 0.45, 34);
  const textTop = height * marks.textFrom;
  const textBottom = height * marks.textTo;
  ctx.fillStyle = "rgba(13, 14, 22, 0.55)";
  ctx.fillRect(16, textTop, width - 32, textBottom - textTop);

  write(ctx, words.avatar, start, avatarY, "center", 18, radius * 1.7);
  write(
    ctx,
    words.effectMirror,
    width - start,
    avatarY + radius + 18,
    "center",
    12,
    radius * 2.6,
  );
  write(ctx, words.name, 28, nameTop + 17, "left", 20, width * 0.45 - 24);
  write(
    ctx,
    words.effectText,
    width / 2,
    (textTop + textBottom) / 2,
    "center",
    22,
    width - 72,
  );
  write(ctx, words.effectCut, width / 2, cut / 2, "center", 15, width - 48);
  write(
    ctx,
    words.effectCut,
    width / 2,
    height - cut / 2,
    "center",
    15,
    width - 48,
  );
  write(
    ctx,
    words.effectRules,
    width / 2,
    height - cut - 22,
    "center",
    18,
    width - 48,
  );
}

/** A template drawn in the person's language, on a canvas of its size */
async function drawTemplate(
  kind: CommunityKind,
  words: TemplateWords,
  direction: PlateDirection,
) {
  const decoration = kind === "decorations";
  const effect = kind === "effects";
  const canvas = document.createElement("canvas");
  canvas.width = effect
    ? EFFECT_WIDTH
    : decoration
      ? DECORATION_SIZE
      : PLATE_WIDTH;
  canvas.height = effect
    ? EFFECT_HEIGHT
    : decoration
      ? DECORATION_SIZE
      : PLATE_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;

  // a font not used on screen yet would come out in the fallback
  await document.fonts?.load(font(15), Object.values(words).join(" "));
  ctx.direction = direction;
  if (effect) drawEffectTemplate(ctx, words);
  else if (decoration) drawDecorationTemplate(ctx, words);
  else drawPlateTemplate(ctx, words);
  return canvas;
}

/**
 * A template as a picture to show before it is downloaded (an object URL:
 * revoke it when done), so a creator sees the guide in the studio itself
 */
export async function templatePicture(
  kind: CommunityKind,
  words: TemplateWords,
  direction: PlateDirection,
) {
  const canvas = await drawTemplate(kind, words, direction);
  if (!canvas) return undefined;
  const blob = await new Promise<Blob | null>((done) =>
    canvas.toBlob(done, "image/png"),
  );
  return blob ? URL.createObjectURL(blob) : undefined;
}

/** Draw a template in the person's language and download it */
export async function downloadTemplate(
  kind: CommunityKind,
  words: TemplateWords,
  direction: PlateDirection,
) {
  const canvas = await drawTemplate(kind, words, direction);
  if (!canvas) return;
  const decoration = kind === "decorations";
  const effect = kind === "effects";
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = effect
      ? "zrzur-effect-template.png"
      : decoration
        ? "zrzur-decoration-template.png"
        : "zrzur-nameplate-template.png";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, "image/png");
}
