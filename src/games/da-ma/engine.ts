/**
 * Rules of 打馬: three dice, four horses each, first with all horses home wins.
 *
 * Every throw comes from a number kept in the state, so the same position always gives the same
 * throw: taking a move back can never bring a better one. `viewFor` hides that number.
 */

import type { GameEngine, GameResult } from '../types';
import { HOME, START, isShared } from './path';

export const HORSES = 4;
export const DICE = 3;
/** This many horses on one place cannot be knocked, and no rival gets past them */
export const WALL = 2;
/** Turns each before the game is settled by who came furthest; a normal game takes about 19 */
export const TURNS_PER_PLAYER = 50;

/** horses[player][place]: how many stand there */
export type Horses = readonly (readonly number[])[];

/** Throw the dice, or move one horse by one of them */
export type Action = { kind: 'throw' } | { kind: 'move'; from: number; die: number };

export interface LastMove {
  player: number;
  from: number;
  to: number;
  /** Whose horse was sent back to the start */
  knocked: number | null;
  /** `State.count` right after it, to tell a new one from an old one */
  moment: number;
}

export interface State {
  horses: Horses;
  turn: number;
  lastThrow: { player: number; dice: number[]; moment: number } | null;
  /** Dice still to be used. Empty: the player to move has to throw. */
  left: number[];
  /** This throw earned another one */
  throwsAgain: boolean;
  turnsLeft: number;
  /** Actions so far */
  count: number;
  lastMove: LastMove | null;
  /** By player: horses knocked back since their latest throw */
  lost: number[];
  /** Where the next throw comes from. Zero in a view. */
  seed: number;
}

export const engine: GameEngine<State, Action> = {
  start(playerCount, random) {
    const horses = Array.from({ length: playerCount }, () => {
      const places = Array<number>(HOME + 1).fill(0);
      places[START] = HORSES;
      return places;
    });
    const turn = Math.floor(random() * playerCount);
    return {
      horses,
      turn,
      lastThrow: null,
      left: [],
      throwsAgain: false,
      turnsLeft: TURNS_PER_PLAYER * playerCount,
      count: 0,
      lastMove: null,
      lost: horses.map(() => 0),
      seed: Math.floor(random() * 2 ** 32),
    };
  },

  playersToAct: state => (isOver(state) ? [] : [state.turn]),

  legalActions(state, player) {
    if (isOver(state) || player !== state.turn) return [];
    return state.left.length === 0 ? [{ kind: 'throw' }] : findMoves(state);
  },

  apply(state, player, action) {
    if (isOver(state) || player !== state.turn) throw new Error('Not this player’s turn');
    const isThrow = state.left.length === 0;
    if (isThrow !== (action.kind === 'throw')) throw new Error('Not the time for this');
    return action.kind === 'throw' ? throwDice(state) : move(state, action);
  },

  result(state): GameResult | null {
    const winner = state.horses.findIndex(places => places[HOME] === HORSES);
    if (winner >= 0) return { winner, reason: `${HORSES} 匹都到終點` };
    if (state.turnsLeft > 0) return null;
    const scores = state.horses.map(scoreOf);
    const best = Math.max(...scores);
    const isDraw = scores.filter(score => score === best).length > 1;
    return { winner: isDraw ? null : scores.indexOf(best), reason: '回合用完，走最遠的贏' };
  },

  isOut: () => false,
  viewFor: state => ({ ...state, seed: 0 }),
  revealed: (_, action) => action.kind === 'throw',
};

const isOver = ({ horses, turnsLeft }: State) =>
  turnsLeft === 0 || horses.some(places => places[HOME] === HORSES);

/** Horses at home first, then all steps together */
const scoreOf = (places: readonly number[]) =>
  places[HOME] * HORSES * HOME + places.reduce((sum, count, place) => sum + count * place, 0);

export const isTriple = (dice: readonly number[]) =>
  dice.length === DICE && dice.every(die => die === dice[0]);

/** Where a horse goes with one die, or null if it cannot */
export function findTarget(
  horses: Horses,
  player: number,
  from: number,
  die: number
): number | null {
  if (from === HOME || horses[player][from] === 0) return null;
  const to = Math.min(from + die, HOME);
  for (let place = from + 1; place <= to; place++) {
    if (isShared(place)) continue;
    if (horses.some((places, other) => other !== player && places[place] >= WALL)) return null;
  }
  return to;
}

/** The horses after a move that `findTarget` allowed */
export function moveHorse(horses: Horses, player: number, from: number, to: number): Horses {
  return horses.map((places, owner) => {
    if (owner !== player && (isShared(to) || places[to] === 0)) return places;
    const next = [...places];
    if (owner === player) {
      next[from]--;
      next[to]++;
    } else {
      next[to] = 0;
      next[START]++;
    }
    return next;
  });
}

/** One for each place and each different die left */
function findMoves({ horses, turn, left }: State): Action[] {
  const dice = [...new Set(left)];
  return horses[turn].flatMap((_, from) =>
    dice
      .filter(die => findTarget(horses, turn, from, die) !== null)
      .map((die): Action => ({ kind: 'move', from, die }))
  );
}

function throwDice(state: State): State {
  const dice: number[] = [];
  let { seed } = state;
  while (dice.length < DICE) {
    seed = (seed + 0x6d2b79f5) >>> 0;
    dice.push(1 + Math.floor(scramble(seed) * 6));
  }
  return finishThrow({
    ...state,
    lastThrow: { player: state.turn, dice, moment: state.count + 1 },
    left: dice,
    throwsAgain: isTriple(dice),
    count: state.count + 1,
    lost: state.lost.map((count, player) => (player === state.turn ? 0 : count)),
    seed,
  });
}

/** An even number from 0 up to 1 out of a seed (mulberry32) */
function scramble(seed: number): number {
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
}

function move(state: State, { from, die }: { from: number; die: number }): State {
  const { horses, turn, left } = state;
  const to = left.includes(die) ? findTarget(horses, turn, from, die) : null;
  if (to === null) throw new Error('This horse cannot go there');

  const after = moveHorse(horses, turn, from, to);
  const knocked = horses.findIndex((places, player) => player !== turn && after[player] !== places);
  const used = left.indexOf(die);
  return finishThrow({
    ...state,
    horses: after,
    left: left.filter((_, i) => i !== used),
    throwsAgain: state.throwsAgain || knocked >= 0,
    count: state.count + 1,
    lost: state.lost.map((count, player) => (player === knocked ? count + 1 : count)),
    lastMove: {
      player: turn,
      from,
      to,
      knocked: knocked < 0 ? null : knocked,
      moment: state.count + 1,
    },
  });
}

/** Once no die can be used any more, the same player throws again or the turn passes on */
function finishThrow(state: State): State {
  if (state.horses[state.turn][HOME] === HORSES || findMoves(state).length > 0) return state;
  if (state.throwsAgain) return { ...state, left: [], throwsAgain: false };
  return {
    ...state,
    left: [],
    turn: (state.turn + 1) % state.horses.length,
    turnsLeft: state.turnsLeft - 1,
  };
}
