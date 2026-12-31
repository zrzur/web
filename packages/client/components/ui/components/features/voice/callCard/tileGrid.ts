/**
 * The sizes of the tiles of a call, as in the desktop app
 * (apps/desktop/src/ui/voice/room.rs: `best_grid`, `others_rows`)
 */

/** Room between two tiles (px) */
export const TILE_GAP = 8;
/** The speaking ring reaches 3 px outside a tile: room at the edges */
export const RING_ROOM = 4;
/** People side by side under a large tile */
export const PER_ROW = 4;

const ratio = 16 / 9;

/** The number of columns that gives the largest 16:9 tiles, and their width */
export function bestGrid(count: number, width: number, height: number) {
  const n = Math.max(count, 1);
  let best = { columns: 1, width: 0 };
  for (let columns = 1; columns <= n; columns++) {
    const rows = Math.ceil(n / columns);
    const byWidth = (width - TILE_GAP * (columns - 1)) / columns;
    const byHeight = ((height - TILE_GAP * (rows - 1)) / rows) * ratio;
    const tile = Math.min(byWidth, byHeight);
    if (tile > best.width + 0.5) best = { columns, width: tile };
  }
  return best;
}

/**
 * The people under a large tile: four in a row, two rows at once (one in a
 * low call); with more, a part of the next row shows and the wheel goes on
 */
export function othersRows(count: number, width: number, height: number) {
  const total = Math.max(Math.ceil(count / PER_ROW), 1);
  const shown = Math.min(total, height < 420 ? 1 : 2);
  const share = shown === 1 ? 0.2 : 0.34;
  const byHeight =
    Math.max((height * share - TILE_GAP * (shown - 1)) / shown, 72) * ratio;
  const tile = Math.max(
    Math.floor(
      Math.min(byHeight, (width - TILE_GAP * (PER_ROW - 1)) / PER_ROW),
    ),
    1,
  );
  const tileHeight = tile / ratio;
  const more = total > shown ? TILE_GAP + tileHeight * 0.3 : 0;
  return {
    tile,
    /** the width of a full row: a fifth tile never fits in it */
    row: PER_ROW * tile + (PER_ROW - 1) * TILE_GAP + 1,
    height: Math.ceil(shown * tileHeight + (shown - 1) * TILE_GAP + more),
  };
}
