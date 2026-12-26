/**
 * Where the arena stands on the screen, and which way round
 */

import { Platform, ViewStyle } from 'react-native';
import { ARENA } from './engine';
import type { Spot } from './physics';

/** In a browser a pull would otherwise scroll or reload the page */
export const NO_SCROLLING = Platform.OS === 'web' ? ({ touchAction: 'none' } as ViewStyle) : null;

/** Thickness of the edge around the sand, in units */
export const EDGE = 46;
/** As far as a piece can be pulled, in dp: about as far as a thumb goes */
const LONGEST_PULL = 118;
const LARGEST_ARENA = 270;
/** Part of the free height above the arena; below there has to be room to pull */
const ABOVE = 0.35;

export interface Layout {
  /** dp for one unit */
  unit: number;
  /** Middle of the arena, in dp from the top left corner of the board */
  middle: Spot;
  /** dp for a full pull */
  fullPull: number;
  /** To the screen, and back */
  toScreen: (spot: Spot) => Spot;
  toArena: (point: Spot) => Spot;
  /** Only the direction and the length of something, not its place */
  turnBack: (way: Spot) => Spot;
  turn: (way: Spot) => Spot;
}

/** The viewer's own pieces are at the bottom */
export function layoutFor(
  width: number,
  height: number,
  playerCount: number,
  viewer: number
): Layout {
  const radius = Math.max(40, Math.min(width / 2, height / 2, LARGEST_ARENA));
  const unit = radius / (ARENA + EDGE);
  const middle: Spot = [width / 2, radius + (height - radius * 2) * ABOVE];
  const angle = (-2 * Math.PI * viewer) / playerCount;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const turn = ([x, y]: Spot): Spot => [x * cos - y * sin, x * sin + y * cos];
  const turnBack = ([x, y]: Spot): Spot => [x * cos + y * sin, -x * sin + y * cos];
  return {
    unit,
    middle,
    fullPull: Math.min(LONGEST_PULL, radius * 0.7),
    turn,
    turnBack,
    toScreen: spot => {
      const [x, y] = turn(spot);
      return [middle[0] + x * unit, middle[1] + y * unit];
    },
    toArena: ([x, y]) => turnBack([(x - middle[0]) / unit, (y - middle[1]) / unit]),
  };
}
