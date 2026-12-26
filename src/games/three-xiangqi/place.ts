/**
 * Turns the points of the board into places on the screen
 */

import { SIDE_POINTS } from './geometry';
import { Layout, THREE_SIDES, TWO_SIDES } from './layouts';

export interface Spot {
  x: number;
  y: number;
}

export interface Placing {
  layout: Layout;
  width: number;
  height: number;
  /** Least distance between two points */
  spacing: number;
  spots: Spot[];
}

/** The drawing that leaves most room for each piece; `bottom` is the side drawn nearest */
export function placePoints(sides: number, bottom: number, width: number, height: number): Placing {
  const widthOf = ({ aspect }: Layout) => Math.min(width, height / aspect);
  const layout = (sides === 2 ? TWO_SIDES : THREE_SIDES).reduce((best, other) =>
    other.spacing * widthOf(other) > best.spacing * widthOf(best) ? other : best
  );
  const scale = widthOf(layout);
  const total = sides * SIDE_POINTS;
  return {
    layout,
    width: scale,
    height: scale * layout.aspect,
    spacing: layout.spacing * scale,
    spots: Array.from({ length: total }, (_, index) => {
      const drawn = (index - bottom * SIDE_POINTS + total) % total;
      return {
        x: (layout.points[drawn * 2] / 1000) * scale,
        y: (layout.points[drawn * 2 + 1] / 1000) * scale,
      };
    }),
  };
}

export function nearestSpot(spots: Spot[], x: number, y: number): number {
  let nearest = 0;
  let least = Infinity;
  spots.forEach((spot, index) => {
    const distance = Math.hypot(spot.x - x, spot.y - y);
    if (distance < least) {
      least = distance;
      nearest = index;
    }
  });
  return nearest;
}
