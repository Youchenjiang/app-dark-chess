/**
 * 彈棋 - Flick pieces across the sand until only one side is left on it. The rules, as plain
 * functions; what a shot does is in physics.ts.
 */

import type { GameEngine, GameResult } from '../types';
import { FULL_PULL, Ground, Shot, Spot, simulate } from './physics';
import { CIRCLES, TEAMS, Team, isTeam, turnToSeat } from './places';
import { GENERAL, SIZE, ownerOf } from './units';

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
  /** Where every piece is; null once it fell */
  spots: (Spot | null)[];
  /** What every piece is, also once it fell */
  kinds: number[];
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

/** Before the game: which pieces one brings, and on which circles */
export interface LineUp {
  team: Team;
}
export type Action = Shot | LineUp;
export const isLiningUp = (action: Action): action is LineUp => 'team' in action;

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
    const { team, ...rest } = action as LineUp;
    return state.ready[player] === false && Object.keys(rest).length === 0 && isTeam(team);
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

type Pieces = Pick<State, 'spots' | 'kinds'>;

/** Puts the team of one side on the sand, in new lists */
function withTeam({ spots, kinds }: Pieces, player: number, team: Team): Pieces {
  const places = team.map(([circle]) => CIRCLES[circle]);
  const turned = turnToSeat(places, player, spots.length / SIZE);
  const isOwn = (piece: number) => ownerOf(piece) === player;
  return {
    spots: spots.map((spot, piece) => (isOwn(piece) ? turned[piece % SIZE] : spot)),
    kinds: kinds.map((kind, piece) => (isOwn(piece) ? team[piece % SIZE][1] : kind)),
  };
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
      ...withTeam(state, player, action.team),
      ready: state.ready.map((isReady, side) => isReady || side === player),
    };
  }
  const { piece, dx, dy } = action;
  const ground = { radius: state.radius, isFenced: isFenced(state) };
  const { spots } = simulate(state.spots, state.kinds, action, ground);
  const last = { piece, dx, dy, ...ground, spots: state.spots };
  const next: State = { ...state, spots, last, count: state.count + 1 };

  const hasPieces = (side: number) => countPieces(next, side) > 0;
  const hasKnockedOut = spots.some(
    (spot, i) => !spot && state.spots[i] !== null && ownerOf(i) !== player
  );
  if (state.kinds[piece] === GENERAL && hasKnockedOut && spots[piece]) return next;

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
    const pieces = Array.from({ length: playerCount * SIZE }, () => 0);
    const empty: Pieces = { spots: pieces.map(() => null), kinds: pieces };
    return {
      ...players.reduce((all, player) => withTeam(all, player, TEAMS[0]), empty),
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
      return TEAMS.map(team => ({ team: team.map(([circle, kind]) => [circle, kind]) }));
    }
    if (result(state) || player !== state.turn) return [];
    return Array.from({ length: SIZE }, (_, i) => player * SIZE + i).flatMap(piece => {
      return state.spots[piece] ? SAMPLES.map(([dx, dy]) => ({ piece, dx, dy })) : [];
    });
  },
  isAllowed,
  apply,
  result,
  isOut: (state, player) => countPieces(state, player) === 0,
  // What the others bring is shown once everybody is ready, so that nobody gains by being last
  viewFor: (state, viewer) =>
    !isPreparing(state)
      ? state
      : {
          ...state,
          ...state.ready.reduce(
            (all: Pieces, _, player) => (player === viewer ? all : withTeam(all, player, TEAMS[0])),
            { spots: state.spots, kinds: state.kinds }
          ),
        },
  revealed: () => false,
};
