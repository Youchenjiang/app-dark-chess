/**
 * Where the arena stands on the screen, and which way round. One looks down on it at an angle, so
 * what lies on the ground is as wide as it is, but less high.
 */

import { Platform, ViewStyle } from 'react-native';
import { ARENA } from './engine';
import type { Spot } from './physics';
import { SIZE, ownerOf } from './units';

/** In a browser a pull would otherwise scroll or reload the page */
export const NO_SCROLLING = Platform.OS === 'web' ? ({ touchAction: 'none' } as ViewStyle) : null;

/** Height of a circle on the ground, as a part of its width */
export const TILT = 0.7;
/** Width of the bank around the sand, in units */
export const BANK = 66;
/** Of the largest figure, above and below the spot it stands on, in units */
export const TALLEST = 275;
/** As far as a piece can be pulled, in dp: about as far as a thumb goes */
const LONGEST_PULL = 118;
const LARGEST_ARENA = 300;
/** Part of the free height above the arena; below there has to be room to pull */
const ABOVE = 0.42;

export interface Layout {
  /** dp for one unit */
  unit: number;
  /** Middle of the arena, in dp from the top left corner of the board */
  middle: Spot;
  /** dp for a full pull, along the ground */
  fullPull: number;
  /** To the screen */
  toScreen: (spot: Spot) => Spot;
  /** Turns only a direction along the ground: to how the viewer sees it, and back */
  turn: (way: Spot) => Spot;
  turnBack: (way: Spot) => Spot;
}

function layoutOf(unit: number, middle: Spot, fullPull: number, angle: number): Layout {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const turn = ([x, y]: Spot): Spot => [x * cos - y * sin, x * sin + y * cos];
  return {
    unit,
    middle,
    fullPull,
    turn,
    turnBack: ([x, y]) => [x * cos + y * sin, -x * sin + y * cos],
    toScreen: spot => {
      const [x, y] = turn(spot);
      return [middle[0] + x * unit, middle[1] + y * unit * TILT];
    },
  };
}

/** The whole arena, with the viewer's own pieces at the bottom */
export function layoutFor(
  width: number,
  height: number,
  playerCount: number,
  viewer: number
): Layout {
  // Room for whoever breaks on the bank
  const whole = ARENA + BANK + 24;
  // Room for whoever stands at the far edge
  const radius = Math.min(
    width / 2,
    (height * whole) / (whole * 2 * TILT + TALLEST),
    LARGEST_ARENA
  );
  const unit = radius / whole;
  const free = height - radius * 2 * TILT;
  return layoutOf(
    unit,
    [width / 2, radius * TILT + Math.max(TALLEST * unit * 0.75, free * ABOVE)],
    Math.min(LONGEST_PULL, radius * 0.7),
    (-2 * Math.PI * viewer) / playerCount
  );
}

/** Closer to the own part of it, for putting pieces in place */
export function layoutOfOwnPart(width: number, height: number): Layout {
  // From the heads of the front row down to the bank, and as wide as the back row with some sand
  const unit = Math.min(width / 1090, height / (TALLEST + (ARENA + BANK - 330) * TILT), 0.46);
  return layoutOf(unit, [width / 2, height - (ARENA + BANK) * TILT * unit], 0, 0);
}

/** Everybody looks to the middle: whoever is on the right looks the other way */
export const isFacingLeft = (piece: number, viewer: number, playerCount: number): boolean =>
  (ownerOf(piece) - viewer + playerCount) % playerCount === playerCount - 1 &&
  playerCount * SIZE > piece;
