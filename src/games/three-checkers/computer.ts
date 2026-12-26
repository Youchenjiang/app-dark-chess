/**
 * Computer opponents for Chinese checkers
 * Pure TypeScript - NO React dependencies
 *
 * easy: sees only holes up to two away, and does not always take the best of them
 * normal: the best single move, long chains of jumps included
 * hard: also plans its own next moves, so it builds ladders of pieces to jump over, and leaves the
 *   others less to jump over
 */

import type { Level, ThinkingOptions } from '../types';
import { Move, Position, State, findMoves, isHome, sideOf, starOf } from './engine';
import type { Star } from './star';

/** How many moves the hard computer looks into, at each move of its plan */
const PLAN_WIDTHS = [8];
/** Own moves the hard computer makes a plan for */
const FIRST_MOVES = 20;
/** What a planned move counts for, since the others may well be in the way by then */
const PLAN_PART = 0.7;
/** What the best next move of another player counts for: leaving them less is good too */
const RIVAL_PART = 0.4;
/** From this part of the moves on it only hurries home, so nobody stands in the way for good */
const HURRY_AFTER = 0.35;
/** A little chance between moves that are nearly as good, so games differ */
const VARIETY = 0.3;

/**
 * What a piece in a hole still costs a player who goes to a goal. Grows faster far from the goal,
 * so nobody is left behind, and a little away from the middle line, where there is most to jump
 * over.
 */
function weigh({ holes, middle, distance }: Star, goalTip: number): number[] {
  const tip = holes[goalTip];
  // Two of the three coordinates are alike on the line from the home to the goal
  const [a, b] = (['x', 'y', 'z'] as const).filter(axis => Math.abs(tip[axis]) !== middle * 2);
  return holes.map(hole => {
    const steps = distance(hole.index, goalTip);
    return steps + 0.04 * steps * steps + 0.08 * Math.abs(hole[a] - hole[b]);
  });
}

/** Worked out once for each board and goal */
const weights = new Map<string, number[]>();
function costsOf(position: Position, player: number): number[] {
  const star = starOf(position);
  const { goalTip } = sideOf(position, player);
  const key = `${star.size}:${goalTip}`;
  const costs = weights.get(key) ?? weigh(star, goalTip);
  weights.set(key, costs);
  return costs;
}

interface Plan {
  move: Move;
  cost: number;
}

/** Every move of a player with what is left to do after it, best first */
function rankMoves(position: Position, player: number, costs: number[]): Plan[] {
  return findMoves(position, player)
    .map(move => ({ move, cost: costs[move.to] - costs[move.from] }))
    .sort((a, b) => a.cost - b.cost);
}

/** The lowest cost a player gets to in the next moves of a plan, if the others stood still */
function planAhead(
  position: Position,
  player: number,
  costs: number[],
  widths: number[],
  options: ThinkingOptions
): number {
  // Every move saved counts once it is over
  if (isHome(position, player)) return -10 * (widths.length + 1);
  const plans = rankMoves(position, player, costs);
  if (plans.length === 0) return 0;
  if (widths.length === 0) return plans[0].cost;

  let best = plans[0].cost;
  for (const { move, cost } of plans.slice(0, widths[0])) {
    if (options.isPastDeadline()) break;
    const next = playFor(position, player, move);
    best = Math.min(best, cost + planAhead(next, player, costs, widths.slice(1), options));
  }
  return best;
}

function playFor(position: Position, player: number, { from, to }: Move): Position {
  const pieces = [...position.pieces];
  pieces[from] = null;
  pieces[to] = player;
  return { ...position, pieces };
}

/** What the best next moves of the other players bring them, all together; below zero if any */
function leftToOthers(position: Position, player: number): number {
  let sum = 0;
  for (let other = 0; other < position.playerCount; other++) {
    if (other === player) continue;
    const [best] = rankMoves(position, other, costsOf(position, other));
    if (best) sum += best.cost;
  }
  return sum;
}

export function chooseAction(
  view: State,
  player: number,
  level: Level,
  options: ThinkingOptions
): Move {
  const { random } = options;
  const costs = costsOf(view, player);
  const { distance } = starOf(view);
  let plans = rankMoves(view, player, costs);

  if (level === 'easy') {
    const forward = plans.filter(({ cost }) => cost < 0);
    const seen = forward.filter(({ move }) => distance(move.from, move.to) <= 2);
    const choices = [seen, forward, plans].find(({ length }) => length > 0)!;
    return choices[Math.floor(random() * Math.min(choices.length, 4))].move;
  }

  if (level === 'hard') {
    const { movesPerPlayer } = starOf(view);
    const isLate = view.movesLeft < movesPerPlayer * view.playerCount * (1 - HURRY_AFTER);
    const rivalPart = isLate ? 0 : RIVAL_PART;
    plans = plans.slice(0, FIRST_MOVES).map(({ move, cost }) => {
      if (options.isPastDeadline()) return { move, cost };
      const next = playFor(view, player, move);
      const ahead = planAhead(next, player, costs, PLAN_WIDTHS, options);
      const total = cost + PLAN_PART * ahead - rivalPart * leftToOthers(next, player);
      return { move, cost: total };
    });
  }
  const varied = plans.map(({ move, cost }) => ({ move, cost: cost + random() * VARIETY }));
  return varied.reduce((best, plan) => (plan.cost < best.cost ? plan : best)).move;
}
