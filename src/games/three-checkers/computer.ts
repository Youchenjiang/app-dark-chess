/**
 * Computer opponents for Chinese checkers
 * Pure TypeScript - NO React dependencies
 *
 * easy: sees only holes up to two away, and does not always take the best of them
 * normal: the best single move, long chains of jumps included
 * hard: also plans its own next moves, so it builds ladders of pieces to jump over
 */

import type { Level, ThinkingOptions } from '../types';
import { Move, State, findMoves, isHome } from './engine';
import { HOLES, PlayerCount, SIDES, distance } from './star';

type Position = Pick<State, 'playerCount' | 'pieces'>;

/** How many moves the hard computer looks into, at each move of its plan */
const PLAN_WIDTHS = [8];
/** Own moves the hard computer makes a plan for */
const FIRST_MOVES = 20;
/** A little chance between moves that are nearly as good, so games differ */
const VARIETY = 0.3;

/**
 * What a piece in a hole still costs its player, by number of players, player and hole. Grows
 * faster far from the goal, so nobody is left behind, and a little away from the middle line,
 * where there is most to jump over.
 */
const COSTS: Record<PlayerCount, number[][]> = {
  2: SIDES[2].map(costsOf),
  3: SIDES[3].map(costsOf),
};

function costsOf({ goalTip }: { goalTip: number }): number[] {
  const tip = HOLES[goalTip];
  return HOLES.map(hole => {
    const steps = distance(hole.index, goalTip);
    // Two of the three coordinates are alike on the line from the home to the goal
    const others = (['x', 'y', 'z'] as const).filter(axis => Math.abs(tip[axis]) !== 8);
    const aside = Math.abs(hole[others[0]] - hole[others[1]]);
    return steps + 0.04 * steps * steps + 0.08 * aside;
  });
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

function playFor({ playerCount, pieces }: Position, player: number, { from, to }: Move): Position {
  const next = [...pieces];
  next[from] = null;
  next[to] = player;
  return { playerCount, pieces: next };
}

export function chooseAction(
  view: State,
  player: number,
  level: Level,
  options: ThinkingOptions
): Move {
  const { random } = options;
  const costs = COSTS[view.playerCount][player];
  let plans = rankMoves(view, player, costs);

  if (level === 'easy') {
    const seen = plans.filter(({ move, cost }) => cost < 0 && distance(move.from, move.to) <= 2);
    const choices = seen.length > 0 ? seen : plans;
    return choices[Math.floor(random() * Math.min(choices.length, 4))].move;
  }

  if (level === 'hard') {
    plans = plans.slice(0, FIRST_MOVES).map(({ move, cost }) => ({
      move,
      cost: options.isPastDeadline()
        ? cost
        : cost + planAhead(playFor(view, player, move), player, costs, PLAN_WIDTHS, options),
    }));
  }
  const varied = plans.map(({ move, cost }) => ({ move, cost: cost + random() * VARIETY }));
  return varied.reduce((best, plan) => (plan.cost < best.cost ? plan : best)).move;
}
