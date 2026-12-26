/**
 * Where the holes of the star are drawn, in units of the distance between two neighbours
 */

import { HOLES, NEIGHBOURS } from './star';

const ROW = Math.sqrt(3) / 2;
/** Size of the star, half a unit of room around the outermost holes included */
export const STAR_WIDTH = 13;
export const STAR_HEIGHT = 16 * ROW + 1;

export interface Point {
  x: number;
  y: number;
}

/** Middle of each hole, from the top left of the star */
export const PLACES: readonly Point[] = HOLES.map(({ x, y, z }) => ({
  x: STAR_WIDTH / 2 + (x - z) / 2,
  y: STAR_HEIGHT / 2 + y * ROW,
}));

/** Every straight line through neighbouring holes, from end to end */
export const LINES: readonly { from: Point; to: Point; angle: number }[] = [0, 1, 2].flatMap(
  direction =>
    HOLES.filter(({ index }) => NEIGHBOURS[index][direction + 3] === null).map(({ index }) => {
      let end = index;
      for (let next: number | null = index; next !== null; next = NEIGHBOURS[end][direction]) {
        end = next;
      }
      const from = PLACES[index];
      const to = PLACES[end];
      return { from, to, angle: Math.atan2(to.y - from.y, to.x - from.x) };
    })
);

/** The nearest of some holes to a point, or null when none is within reach */
export function findNearest(holes: readonly number[], { x, y }: Point, reach: number) {
  let nearest: { hole: number; away: number } | null = null;
  for (const hole of holes) {
    const away = Math.hypot(PLACES[hole].x - x, PLACES[hole].y - y);
    if (away <= reach && (nearest === null || away < nearest.away)) nearest = { hole, away };
  }
  return nearest;
}
