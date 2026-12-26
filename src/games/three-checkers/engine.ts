/**
 * Rules of Chinese checkers for two or three players
 * Pure TypeScript - NO React dependencies
 */

import type { GameEngine, GameResult } from '../types';
import { HOLES, NEIGHBOURS, PIECES_PER_PLAYER, PlayerCount, SIDES, Side, distance } from './star';

export interface State {
  playerCount: PlayerCount;
  /** Player whose piece is in each hole, null for an empty hole */
  pieces: (number | null)[];
  /** Player to move; of no meaning once the game has ended */
  turn: number;
  /** Moves of all players together before the game is stopped and counted */
  movesLeft: number;
}

export interface Move {
  from: number;
  to: number;
}

type Position = Pick<State, 'playerCount' | 'pieces'>;

/** A usual game takes 30 to 50; this only stops games that go nowhere */
export const MOVES_PER_PLAYER = 100;
/** With this many of their own in a full corner, a player is home whoever else sits in it */
const ENOUGH_IN_GOAL = PIECES_PER_PLAYER / 2 + 1;

const END_REASONS = { home: '全部到家', counted: '步數到了，比誰走得遠' };

export const sideOf = ({ playerCount }: Position, player: number): Side =>
  SIDES[playerCount][player];

/** Whether a player's piece may end its move in a hole, given where it started */
function mayStop(side: Side, from: number, to: number): boolean {
  const { corner } = HOLES[to];
  // Once in the goal a piece stays there
  if (HOLES[from].corner === side.goal) return corner === side.goal;
  // Other corners may be crossed, not used as a resting place
  return corner === null || corner === side.goal || corner === side.home;
}

/**
 * Every hole the piece in a hole can end in: one step away, or jumps in a row, each over one
 * neighbouring piece of any player into the empty hole right behind it. `cameFrom` tells for each
 * hole it can jump to which one it was in before.
 */
function explore(position: Position, from: number): { stops: number[]; cameFrom: number[] } {
  const { pieces } = position;
  const side = sideOf(position, pieces[from]!);
  const stops: number[] = [];
  const cameFrom: number[] = [];
  cameFrom[from] = from;

  const jumped = [from];
  for (const at of jumped) {
    const around = NEIGHBOURS[at];
    for (let direction = 0; direction < around.length; direction++) {
      const over = around[direction];
      // The hole it left is empty by now, so there is nothing to jump over
      if (over === null || over === from || pieces[over] === null) continue;
      const landing = NEIGHBOURS[over][direction];
      if (landing === null || pieces[landing] !== null) continue;
      if (cameFrom[landing] !== undefined) continue;
      cameFrom[landing] = at;
      jumped.push(landing);
      if (mayStop(side, from, landing)) stops.push(landing);
    }
  }

  // Jumps never lead to a hole next to the first one, so no hole comes up twice
  for (const next of NEIGHBOURS[from]) {
    if (next !== null && pieces[next] === null && mayStop(side, from, next)) stops.push(next);
  }
  return { stops, cameFrom };
}

export function findStops(position: Position, from: number): number[] {
  return position.pieces[from] === null ? [] : explore(position, from).stops;
}

/** The way a move went, worked out from the position after it */
export function findPathOf({ playerCount, pieces }: Position, { from, to }: Move): number[] {
  const before = [...pieces];
  before[from] = pieces[to];
  before[to] = null;
  const { cameFrom } = explore({ playerCount, pieces: before }, from);
  if (cameFrom[to] === undefined) return [from, to]; // A step
  const path = [to];
  while (path[0] !== from) path.unshift(cameFrom[path[0]]);
  return path;
}

export function findMoves(position: Position, player: number): Move[] {
  return position.pieces.flatMap((owner, from) =>
    owner === player ? findStops(position, from).map(to => ({ from, to })) : []
  );
}

export function countInGoal(position: Position, player: number): number {
  return sideOf(position, player).goalHoles.filter(hole => position.pieces[hole] === player).length;
}

/**
 * Home once the goal is full. With two players the goal is where the other one started, and
 * pieces that never leave it cannot spoil the game: more than half of the corner is enough.
 */
export function isHome(position: Position, player: number): boolean {
  return (
    countInGoal(position, player) >= ENOUGH_IN_GOAL &&
    sideOf(position, player).goalHoles.every(hole => position.pieces[hole] !== null)
  );
}

/** Steps a player's pieces are from the point of the goal, all together */
export function countSteps(position: Position, player: number): number {
  const { goalTip } = sideOf(position, player);
  return position.pieces.reduce<number>(
    (sum, owner, hole) => (owner === player ? sum + distance(hole, goalTip) : sum),
    0
  );
}

const playersOf = ({ playerCount }: Position) => SIDES[playerCount].map((_, player) => player);

/** Most pieces home, then fewest steps to go; null when the best are level */
function findFurthest(position: Position): number | null {
  const [first, second] = playersOf(position)
    .map(player => ({
      player,
      inGoal: countInGoal(position, player),
      steps: countSteps(position, player),
    }))
    .sort((a, b) => b.inGoal - a.inGoal || a.steps - b.steps);
  const isLevel = first.inGoal === second.inGoal && first.steps === second.steps;
  return isLevel ? null : first.player;
}

function result(state: State): GameResult | null {
  const home = playersOf(state).find(player => isHome(state, player));
  if (home !== undefined) return { winner: home, reason: END_REASONS.home };
  if (state.movesLeft > 0) return null;
  return { winner: findFurthest(state), reason: END_REASONS.counted };
}

/** The next player who can move; nobody being able to counts as running out of moves */
function passTurn(state: State): State {
  const { playerCount } = state;
  for (let i = 1; i <= playerCount; i++) {
    const turn = (state.turn + i) % playerCount;
    if (findMoves(state, turn).length > 0) return { ...state, turn };
  }
  return { ...state, movesLeft: 0 };
}

export const engine: GameEngine<State, Move> = {
  start(playerCount, random) {
    const count = playerCount as PlayerCount;
    const pieces: State['pieces'] = HOLES.map(() => null);
    SIDES[count].forEach(({ homeHoles }, player) => {
      for (const hole of homeHoles) pieces[hole] = player;
    });
    // Going first helps a little in a race, so chance decides who does
    const turn = Math.floor(random() * count);
    return { playerCount: count, pieces, turn, movesLeft: MOVES_PER_PLAYER * count };
  },

  playersToAct: state => (result(state) ? [] : [state.turn]),

  legalActions: (state, player) =>
    player === state.turn && !result(state) ? findMoves(state, player) : [],

  apply(state, player, { from, to }) {
    if (result(state)) throw new Error('The game has ended');
    if (player !== state.turn) throw new Error('Not the turn of this player');
    if (state.pieces[from] !== player) throw new Error('Not a piece of this player');
    if (!findStops(state, from).includes(to)) throw new Error('This piece cannot get there');

    const pieces = [...state.pieces];
    pieces[from] = null;
    pieces[to] = player;
    return passTurn({ ...state, pieces, movesLeft: state.movesLeft - 1 });
  },

  result,
  // Nobody is knocked out of a race
  isOut: () => false,
  // Everything lies open
  viewFor: state => state,
  revealed: () => false,
};
