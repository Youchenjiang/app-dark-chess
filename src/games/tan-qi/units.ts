/**
 * The five kinds of pieces. Every side has one of each, always in this order.
 *
 * Lengths count in units: the arena has a radius of 1000.
 */

export interface Unit {
  /** The one word on the piece */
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
  { word: '將', skill: '撞出別人，再彈一次', radius: 98, mass: 1.1, speed: 2700 },
  { word: '騎', skill: '衝得最快最遠', radius: 90, mass: 0.95, speed: 3500 },
  { word: '象', skill: '又大又重，推不太動', radius: 126, mass: 2.6, speed: 2150 },
  { word: '車', skill: '飛過去，落地震開大家', radius: 98, mass: 1.1, speed: 0 },
  { word: '卒', skill: '個子小，不容易被撞到', radius: 78, mass: 0.8, speed: 2800 },
];

export const GENERAL = 0;
export const CATAPULT = 3;
export const SIZE = UNITS.length;

/** A piece is known by a number: owner * 5 + kind */
export const ownerOf = (piece: number) => Math.floor(piece / SIZE);
export const kindOf = (piece: number) => piece % SIZE;
export const unitOf = (piece: number) => UNITS[piece % SIZE];
