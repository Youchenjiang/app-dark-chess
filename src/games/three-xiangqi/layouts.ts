/**
 * The boards as they are drawn. Every place is in layouts.json, and the pictures of the lines are
 * made from that same file by a small program, so the two always agree.
 *
 * Order of the points: the side at the bottom, then (three sides) the right and the left one, or
 * the top one. Each side goes row by row from its own back, from its own left.
 */

import type { ImageSourcePropType } from 'react-native';
import data from './layouts.json';

export interface Layout {
  /** Height for a width of 1 */
  aspect: number;
  /** Least distance between two points, as a share of the width */
  spacing: number;
  lines: ImageSourcePropType;
  /** Shares of the width, across and down */
  points: number[][];
}

const LINES: Record<string, ImageSourcePropType> = {
  'three-short': require('./assets/three-short.png'),
  'three-low': require('./assets/three-low.png'),
  'three-middle': require('./assets/three-middle.png'),
  'three-tall': require('./assets/three-tall.png'),
  two: require('./assets/two.png'),
};

function leastDistance(points: number[][]): number {
  let least = Infinity;
  points.forEach(([x, y], i) => {
    for (let j = 0; j < i; j++)
      least = Math.min(least, Math.hypot(x - points[j][0], y - points[j][1]));
  });
  return least;
}

const readLayout = ({ name, width, height, points }: (typeof data.three)[number]): Layout => {
  const places = points.map(([x, y]) => [x / width, y / width]);
  return {
    aspect: height / width,
    spacing: leastDistance(places),
    lines: LINES[name],
    points: places,
  };
};

export const THREE_SIDES = data.three.map(readLayout);
export const TWO_SIDES = data.two.map(readLayout);
