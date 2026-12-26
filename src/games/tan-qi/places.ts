/**
 * The team a side brings, and where it stands before the game: twelve circles, five of them used.
 * Everybody sees their own part of the arena at the bottom, so places are written that way for
 * every side, and turned when they are used.
 */

import type { Spot } from './physics';
import { MOST_OF_A_KIND, SIZE, UNITS } from './units';

/** Far enough apart for any two kinds, and far enough from the edge and from the next side */
export const CIRCLES: readonly Spot[] = [
  [-195, 430],
  [0, 330],
  [195, 430],
  [-395, 570],
  [-200, 630],
  [200, 630],
  [395, 570],
  [-400, 775],
  [-200, 830],
  [0, 730],
  [200, 830],
  [400, 775],
];

/** One piece: which circle it stands on, and its kind */
export type Member = [circle: number, kind: number];
export type Team = Member[];

const [GENERAL, RIDER, ELEPHANT, CATAPULT, SOLDIER] = [0, 1, 2, 3, 4];

/** Ready-made ones, for whoever wants to begin at once. The first has one of each. */
export const TEAMS: readonly Team[] = [
  [
    [1, ELEPHANT],
    [3, SOLDIER],
    [4, RIDER],
    [5, CATAPULT],
    [9, GENERAL],
  ],
  [
    [0, RIDER],
    [2, RIDER],
    [1, ELEPHANT],
    [8, GENERAL],
    [10, CATAPULT],
  ],
  [
    [0, ELEPHANT],
    [2, ELEPHANT],
    [9, GENERAL],
    [7, SOLDIER],
    [11, CATAPULT],
  ],
  [
    [1, ELEPHANT],
    [4, GENERAL],
    [5, GENERAL],
    [8, RIDER],
    [10, SOLDIER],
  ],
  [
    [1, ELEPHANT],
    [4, SOLDIER],
    [5, SOLDIER],
    [7, CATAPULT],
    [11, CATAPULT],
  ],
];

/** Those that won most when the strongest computers played each other a few thousand times */
export const BEST_TEAMS: readonly Team[] = [TEAMS[0], TEAMS[2], TEAMS[4]];

export const countKind = (team: readonly Member[], kind: number): number =>
  team.filter(([, other]) => other === kind).length;

export function isTeam(team: unknown): team is Team {
  if (!Array.isArray(team) || team.length !== SIZE) return false;
  const isMember = (one: unknown): one is Member =>
    Array.isArray(one) &&
    one.length === 2 &&
    one.every(Number.isInteger) &&
    one[0] in CIRCLES &&
    one[1] in UNITS;
  return (
    team.every(isMember) &&
    new Set(team.map(([circle]) => circle)).size === SIZE &&
    team.every(([, kind]) => countKind(team, kind) <= MOST_OF_A_KIND)
  );
}

/** Turned around the middle by one seat */
const SEAT: Record<number, [cos: number, sin: number]> = {
  2: [-1, 0],
  3: [-0.5, Math.sqrt(3) / 2],
};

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
