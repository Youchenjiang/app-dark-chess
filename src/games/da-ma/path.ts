/**
 * The road: 40 places winding inwards on a grid of 6 by 8, around home in the middle.
 *
 * Place 0 is the start, where horses wait and are sent back to, and HOME comes after place 40.
 */

export const COLUMNS = 6;
export const ROWS = 8;
export const START = 0;
export const LAST_PLACE = 40;
export const HOME = LAST_PLACE + 1;

/** Nobody is knocked or blocked here. Every eighth place, as in the old game. */
export const STATIONS: readonly number[] = [8, 16, 24, 32];
/** 函谷關, the station at the end of the outer round */
export const PASS = 24;

/** Places where any number of players may stand together */
export const isShared = (place: number): boolean =>
  place === START || place === HOME || STATIONS.includes(place);

export interface Spot {
  column: number;
  row: number;
}

/** Where a place is on the grid, by place; 0 is a stand-in, as the start is off the grid */
export const SPOTS: readonly Spot[] = layRoad();

function layRoad(): Spot[] {
  const spots: Spot[] = [{ column: 0, row: ROWS }];
  for (let ring = 0; ring < 2; ring++) {
    const left = ring;
    const right = COLUMNS - 1 - ring;
    const top = ring;
    const bottom = ROWS - 1 - ring;
    for (let row = bottom; row >= top; row--) spots.push({ column: left, row });
    for (let column = left + 1; column <= right; column++) spots.push({ column, row: top });
    for (let row = top + 1; row <= bottom; row++) spots.push({ column: right, row });
    for (let column = right - 1; column > left; column--) spots.push({ column, row: bottom });
  }
  return spots;
}
