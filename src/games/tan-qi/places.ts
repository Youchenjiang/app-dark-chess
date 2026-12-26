/**
 * Where a side may put its pieces before the game. Everybody sees their own part of the arena at
 * the bottom, so places are written that way for every side, and turned when they are used.
 */

import type { Spot } from './physics';
import { SIZE, UNITS } from './units';

/** Between a piece and the line to the next side, and between two pieces */
const MARGIN = 12;
const BETWEEN = 6;

/** Sine and cosine of half a side's part: 60 degrees for three, 90 for two */
const HALF: Record<number, [sin: number, cos: number]> = {
  2: [1, 0],
  3: [Math.sqrt(3) / 2, 0.5],
};
/** Turned around the middle by one seat */
const SEAT: Record<number, [cos: number, sin: number]> = {
  2: [-1, 0],
  3: [-0.5, Math.sqrt(3) / 2],
};

/** Ready-made ones: 將 騎 象 車 卒 */
export const LINE_UPS: readonly (readonly Spot[])[] = [
  [
    [0, 800],
    [-290, 690],
    [0, 350],
    [290, 690],
    [-470, 500],
  ],
  [
    [110, 800],
    [-260, 560],
    [0, 520],
    [260, 560],
    [-110, 790],
  ],
  [
    [0, 830],
    [-480, 640],
    [-190, 480],
    [480, 640],
    [230, 420],
  ],
  [
    [170, 480],
    [-330, 700],
    [-150, 420],
    [60, 760],
    [330, 700],
  ],
];

/** Whether a piece of this kind can stand there, whatever else stands there */
export function isInside(kind: number, [x, y]: Spot, playerCount: number, arena: number): boolean {
  const { radius } = UNITS[kind];
  const [sin, cos] = HALF[playerCount];
  const most = arena - radius;
  const toLine = y * sin - Math.abs(x) * cos;
  return x * x + y * y <= most * most && toLine >= radius + MARGIN;
}

export const isTouching = (kind: number, spot: Spot, other: number, place: Spot): boolean => {
  const reach = UNITS[kind].radius + UNITS[other].radius + BETWEEN;
  return (spot[0] - place[0]) ** 2 + (spot[1] - place[1]) ** 2 < reach * reach;
};

export const isLineUp = (places: unknown, playerCount: number, arena: number): places is Spot[] =>
  Array.isArray(places) &&
  places.length === SIZE &&
  places.every(spot => Array.isArray(spot) && spot.length === 2 && spot.every(Number.isInteger)) &&
  (places as Spot[]).every(
    (spot, kind) =>
      isInside(kind, spot, playerCount, arena) &&
      (places as Spot[]).every((other, i) => i <= kind || !isTouching(kind, spot, i, other))
  );

/** From how a player sees their own part to where that is in the arena */
export function turnToSeat(places: readonly Spot[], player: number, playerCount: number): Spot[] {
  const [cos, sin] = SEAT[playerCount];
  let spots = places.map(([x, y]): Spot => [x, y]);
  for (let i = 0; i < player; i++) {
    spots = spots.map(([x, y]) => [x * cos - y * sin, x * sin + y * cos]);
  }
  // -0 would not survive its way through storage
  return spots.map(([x, y]) => [Math.round(x) + 0, Math.round(y) + 0]);
}
