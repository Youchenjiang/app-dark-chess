/**
 * 彈棋 - Flick pieces across the sand until only one side is left on it. The rules, as plain
 * functions; what a shot does is in physics.ts.
 */

import type { GameEngine, GameResult } from '../types';
import { FULL_PULL, Ground, Shot, Spot, simulate } from './physics';
import { LINE_UPS, isLineUp, turnToSeat } from './places';
import { GENERAL, SIZE, UNITS, kindOf, ownerOf } from './units';

export const ARENA = 1000;
/** Shorter pulls are taken back */
export const LEAST_PULL = 14;
/**
 * Nothing can fall off during the first shots of a game. With three that is one each; with two,
 * whoever begins shoots twice, because the first one to push somebody off is ahead.
 */
export const FENCED_SHOTS = 3;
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
  /** Who has put their pieces in place. Until everybody has, nobody shoots. */
  ready: boolean[];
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

/** Before the game: where the own pieces go, seen with the own part of the arena at the bottom */
export interface LineUp {
  places: Spot[];
}
export type Action = Shot | LineUp;
export const isLiningUp = (action: Action): action is LineUp => 'places' in action;

export const isPreparing = ({ ready }: State) => ready.includes(false);

export const playerCountOf = ({ spots }: State) => spots.length / SIZE;
export const countPieces = ({ spots }: State, player: number) =>
  spots.filter((spot, piece) => spot && ownerOf(piece) === player).length;
export const isFenced = ({ count }: State) => count < FENCED_SHOTS;

/** How large the sand is in a round */
export const radiusIn = (round: number) =>
  Math.max(
    SMALLEST_ARENA,
    ARENA - SMALLER_EACH_ROUND * Math.max(0, round - FIRST_SMALLER_ROUND + 1)
  );

export function isAllowed(state: State, player: number, action: unknown): action is Action {
  if (typeof action !== 'object' || action === null) return false;
  if (isPreparing(state)) {
    const { places, ...rest } = action as LineUp;
    return (
      state.ready[player] === false &&
      Object.keys(rest).length === 0 &&
      isLineUp(places, playerCountOf(state), ARENA)
    );
  }
  const { piece, dx, dy, ...rest } = action as Shot;
  if (Object.keys(rest).length > 0) return false;
  if (![piece, dx, dy].every(Number.isInteger)) return false;
  const length = dx * dx + dy * dy;
  return (
    player === state.turn &&
    result(state) === null &&
    !!state.spots[piece] &&
    ownerOf(piece) === player &&
    length >= LEAST_PULL * LEAST_PULL &&
    length <= FULL_PULL * FULL_PULL
  );
}

/** Puts the pieces of one side somewhere, in a new list */
function withPlaces(spots: State['spots'], player: number, places: readonly Spot[]) {
  const turned = turnToSeat(places, player, spots.length / SIZE);
  return spots.map((spot, piece) => (ownerOf(piece) === player ? turned[kindOf(piece)] : spot));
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
  if (!isAllowed(state, player, action)) throw new Error('This is not allowed');
  if (isLiningUp(action)) {
    return {
      ...state,
      spots: withPlaces(state.spots, player, action.places),
      ready: state.ready.map((isReady, side) => isReady || side === player),
    };
  }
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
    const players = Array.from({ length: playerCount }, (_, player) => player);
    return {
      spots: players.flatMap(player => turnToSeat(LINE_UPS[0], player, playerCount)),
      ready: players.map(() => false),
      turn: first,
      first,
      round: 1,
      radius: ARENA,
      count: 0,
      last: null,
    };
  },
  playersToAct(state) {
    if (isPreparing(state)) return state.ready.flatMap((is, player) => (is ? [] : [player]));
    return result(state) ? [] : [state.turn];
  },
  legalActions(state, player) {
    if (isPreparing(state)) {
      if (state.ready[player] !== false) return [];
      return LINE_UPS.map(places => ({ places: places.map(([x, y]): Spot => [x, y]) }));
    }
    if (result(state) || player !== state.turn) return [];
    return UNITS.flatMap((_, kind) => {
      const piece = player * SIZE + kind;
      return state.spots[piece] ? SAMPLES.map(([dx, dy]) => ({ piece, dx, dy })) : [];
    });
  },
  isAllowed,
  apply,
  result,
  isOut: (state, player) => countPieces(state, player) === 0,
  // How the others stand is shown once everybody is ready, so that nobody gains by being last
  viewFor: (state, viewer) =>
    !isPreparing(state)
      ? state
      : {
          ...state,
          spots: state.ready.reduce(
            (spots, _, player) =>
              player === viewer ? spots : withPlaces(spots, player, LINE_UPS[0]),
            state.spots
          ),
        },
  revealed: () => false,
};
