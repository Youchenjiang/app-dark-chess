/**
 * 彈棋 - Flick pieces across the sand until only one side is left on it. The rules, as plain
 * functions; what a shot does is in physics.ts.
 */

import type { GameEngine, GameResult } from '../types';
import { FULL_PULL, Ground, Shot, Spot, simulate } from './physics';
import { GENERAL, SIZE, UNITS, kindOf, ownerOf } from './units';

export const ARENA = 1000;
/** Shorter pulls are taken back */
export const LEAST_PULL = 14;
/** From this round on the sand crumbles away at the edge */
export const FIRST_SMALLER_ROUND = 9;
const SMALLER_EACH_ROUND = 60;
const SMALLEST_ARENA = 400;
/** After this many rounds the pieces are counted */
export const LAST_ROUND = 25;

export interface LastShot extends Shot, Ground {
  /** Where everybody was before it */
  spots: (Spot | null)[];
}

export interface State {
  /** Where every piece is; null once it fell. A piece's number is owner * 5 + kind. */
  spots: (Spot | null)[];
  /** Whose turn it is, and who began */
  turn: number;
  first: number;
  /** Counts from 1 */
  round: number;
  radius: number;
  /** Shots so far */
  count: number;
  last: LastShot | null;
}

export type Action = Shot;

/** Each side's own places, with the middle of the arena above it: 將 騎 象 車 卒 */
const LINE_UP: readonly Spot[] = [
  [0, 800],
  [-290, 690],
  [0, 350],
  [290, 690],
  [-470, 500],
];

/** Turned around the middle by one seat, for so many players */
const TURNS: Record<number, [cos: number, sin: number]> = {
  2: [-1, 0],
  3: [-0.5, Math.sqrt(3) / 2],
};

export function lineUp(playerCount: number): Spot[] {
  const [cos, sin] = TURNS[playerCount];
  const spots: Spot[] = [];
  let own = LINE_UP.map(([x, y]): Spot => [x, y]);
  for (let player = 0; player < playerCount; player++) {
    spots.push(...own.map(([x, y]): Spot => [Math.round(x) + 0, Math.round(y) + 0]));
    own = own.map(([x, y]) => [x * cos - y * sin, x * sin + y * cos]);
  }
  return spots;
}

export const playerCountOf = ({ spots }: State) => spots.length / SIZE;
export const countPieces = ({ spots }: State, player: number) =>
  spots.filter((spot, piece) => spot && ownerOf(piece) === player).length;
export const isFenced = ({ round }: State) => round === 1;

/** How large the sand is in a round */
export const radiusIn = (round: number) =>
  Math.max(
    SMALLEST_ARENA,
    ARENA - SMALLER_EACH_ROUND * Math.max(0, round - FIRST_SMALLER_ROUND + 1)
  );

export function isAllowed(state: State, player: number, action: unknown): action is Action {
  if (typeof action !== 'object' || action === null) return false;
  const { piece, dx, dy, ...rest } = action as Shot;
  if (Object.keys(rest).length > 0) return false;
  if (![piece, dx, dy].every(Number.isInteger)) return false;
  const length = dx * dx + dy * dy;
  return (
    player === state.turn &&
    engine.result(state) === null &&
    !!state.spots[piece] &&
    ownerOf(piece) === player &&
    length >= LEAST_PULL * LEAST_PULL &&
    length <= FULL_PULL * FULL_PULL
  );
}

/** Eight ways, strong and soft: enough for whoever only needs some shot */
const SAMPLES: Spot[] = [FULL_PULL, 110].flatMap(length => {
  const slant = Math.floor(length * Math.SQRT1_2);
  return [
    [0, -length],
    [slant, -slant],
    [length, 0],
    [slant, slant],
    [0, length],
    [-slant, slant],
    [-length, 0],
    [-slant, -slant],
  ] as Spot[];
});

function apply(state: State, player: number, action: Action): State {
  if (!isAllowed(state, player, action)) throw new Error('This shot is not allowed');
  const { piece, dx, dy } = action;
  const ground = { radius: state.radius, isFenced: isFenced(state) };
  const { spots } = simulate(state.spots, action, ground);
  const last = { piece, dx, dy, ...ground, spots: state.spots };
  const next: State = { ...state, spots, last, count: state.count + 1 };

  const hasPieces = (side: number) => countPieces(next, side) > 0;
  const hasKnockedOut = spots.some(
    (spot, i) => !spot && state.spots[i] !== null && ownerOf(i) !== player
  );
  if (kindOf(piece) === GENERAL && hasKnockedOut && spots[piece]) return next;

  const playerCount = playerCountOf(state);
  for (let i = 1; i <= playerCount; i++) {
    const side = (player + i) % playerCount;
    if (side === state.first) {
      next.round += 1;
      next.radius = radiusIn(next.round);
      const isOff = ([x, y]: Spot) => x * x + y * y > next.radius * next.radius;
      next.spots = next.spots.map(spot => (spot && isOff(spot) ? null : spot));
    }
    next.turn = side;
    if (hasPieces(side)) break;
  }
  return next;
}

function result(state: State): GameResult | null {
  const counts = Array.from({ length: playerCountOf(state) }, (_, p) => countPieces(state, p));
  const left = counts.flatMap((count, player) => (count > 0 ? [player] : []));
  if (left.length === 0) return { winner: null, reason: '最後一起掉下去' };
  if (left.length === 1) return { winner: left[0], reason: '只剩這一方在場上' };
  if (state.round <= LAST_ROUND) return null;
  const most = Math.max(...counts);
  const leaders = left.filter(player => counts[player] === most);
  return leaders.length === 1
    ? { winner: leaders[0], reason: '時間到，剩最多棋子' }
    : { winner: null, reason: '時間到，剩一樣多' };
}

export const engine: GameEngine<State, Action> = {
  start(playerCount, random) {
    const first = Math.floor(random() * playerCount);
    return {
      spots: lineUp(playerCount),
      turn: first,
      first,
      round: 1,
      radius: ARENA,
      count: 0,
      last: null,
    };
  },
  playersToAct: state => (result(state) ? [] : [state.turn]),
  legalActions: (state, player) =>
    result(state) || player !== state.turn
      ? []
      : UNITS.flatMap((_, kind) => {
          const piece = player * SIZE + kind;
          return state.spots[piece] ? SAMPLES.map(([dx, dy]) => ({ piece, dx, dy })) : [];
        }),
  isAllowed,
  apply,
  result,
  isOut: (state, player) => countPieces(state, player) === 0,
  viewFor: state => state,
  revealed: () => false,
};
