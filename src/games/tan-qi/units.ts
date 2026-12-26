/**
 * The five kinds of pieces. Every side brings five pieces of its own choice, at most two of a kind.
 *
 * Lengths count in units: the arena has a radius of 1000.
 */

export interface Unit {
  /** The one word it goes by */
  word: string;
  /** What it is good at, on one short line */
  skill: string;
  radius: number;
  /** Heavy ones push others far and hardly move themselves */
  mass: number;
  /** Units a second at a full pull */
  speed: number;
}

export const UNITS: readonly Unit[] = [
  { word: '將', skill: '撞出別人，再彈一次', radius: 68, mass: 1.1, speed: 1230 },
  { word: '騎', skill: '衝得最快最遠', radius: 64, mass: 0.95, speed: 1600 },
  { word: '象', skill: '又大又重，推不太動', radius: 84, mass: 1.7, speed: 880 },
  { word: '車', skill: '飛過去，落地震開大家', radius: 68, mass: 1.1, speed: 0 },
  { word: '卒', skill: '個子小，不容易被撞到', radius: 54, mass: 0.92, speed: 1470 },
];

export const GENERAL = 0;
export const CATAPULT = 3;
/** Pieces of a side */
export const SIZE = 5;
/** Pieces of the same kind on one side, at most */
export const MOST_OF_A_KIND = 2;

/** A piece is known by a number: owner * 5 + its place in the side's list */
export const ownerOf = (piece: number) => Math.floor(piece / SIZE);
