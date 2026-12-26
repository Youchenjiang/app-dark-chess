/**
 * Where the holes of a star are drawn, in units of the distance between two neighbours
 */

import type { Star } from './star';

const ROW = Math.sqrt(3) / 2;

export interface Point {
  x: number;
  y: number;
}

export interface Drawing {
  /** Size of the star, half a unit of room around the outermost holes included */
  width: number;
  height: number;
  /** Middle of each hole, from the top left of the star */
  places: readonly Point[];
  /** Every straight line through neighbouring holes, from end to end */
  lines: readonly { from: Point; to: Point; angle: number }[];
}

function draw({ holes, neighbours, middle }: Star): Drawing {
  const width = middle * 3 + 1;
  const height = middle * 4 * ROW + 1;
  const places = holes.map(({ x, y, z }) => ({
    x: width / 2 + (x - z) / 2,
    y: height / 2 + y * ROW,
  }));
  const lines = [0, 1, 2].flatMap(direction =>
    holes
      .filter(({ index }) => neighbours[index][direction + 3] === null)
      .map(({ index }) => {
        let end = index;
        for (let next: number | null = index; next !== null; next = neighbours[end][direction]) {
          end = next;
        }
        const [from, to] = [places[index], places[end]];
        return { from, to, angle: Math.atan2(to.y - from.y, to.x - from.x) };
      })
  );
  return { width, height, places, lines };
}

const drawings = new Map<Star, Drawing>();

/** Worked out once for each star */
export function getDrawing(star: Star): Drawing {
  const drawing = drawings.get(star) ?? draw(star);
  drawings.set(star, drawing);
  return drawing;
}

/** The nearest of some holes to a point, or null when none is within reach */
export function findNearest(
  places: readonly Point[],
  holes: readonly number[],
  { x, y }: Point,
  reach: number
) {
  let nearest: { hole: number; away: number } | null = null;
  for (const hole of holes) {
    const away = Math.hypot(places[hole].x - x, places[hole].y - y);
    if (away <= reach && (nearest === null || away < nearest.away)) nearest = { hole, away };
  }
  return nearest;
}
