/**
 * Computer opponent
 *
 * A position is judged by who holds the corners and edges, which stones are safe, how many places
 * each player can go, and, near the end, stones. Hard looks a few turns ahead with alpha-beta,
 * treating everyone else as one opponent. Against two rivals that is too gloomy near the end, so
 * there it plays the rest out many times and takes what wins most often.
 */

import type { Level, ThinkingOptions } from '../types';
import {
  EMPTY,
  Placement,
  ReversiAction,
  ReversiState,
  findPlacements,
  getFlips,
  getGrid,
} from './engine';
import type { Grid } from './grid';

/** Random score added by the easier levels */
const NOISE = { easy: 5, normal: 10 };
/** Placements this close count as equal, so hard does not play the same game every time */
const SAME_SCORE = 1;

/** Turns hard looks at after its own, and positions it looks at before it answers */
const MAX_DEPTH = { 2: 4, 3: 2 };
const NODE_BUDGET = 1500;
/** With this many cells left against one rival, hard looks at the rest in full */
const ENDGAME = 9;
/** With this many cells left against two rivals, hard plays the rest out instead */
const PLAY_OUT_FROM = 25;
/** Turns played out before it answers; more made it no stronger */
const PLAY_OUT_TURNS = 4000;
/** How freely everyone plays in those games */
const PLAY_OUT_NOISE = 16;

const CORNER = 23;
const EDGE = 8;
/** Beside an empty corner, where a stone helps rivals into that corner */
const BESIDE_CORNER = -14;
const SAFE = 1.6;
const MOBILITY = 0.6;
/** Stones start to count with this many cells left, up to this much each */
const COUNT_FROM = 28;
const WIN_SCORE = 10000;

interface Weights {
  /** Worth of holding each cell */
  cells: number[];
  /** For cells beside a corner, that corner */
  cornerOf: number[];
}

function weigh({ rays, corners }: Grid): Weights {
  const cornerOf: number[] = new Array(rays.length).fill(EMPTY);
  corners.forEach(corner =>
    rays[corner].forEach(ray => {
      if (ray.length > 0) cornerOf[ray[0]] = corner;
    })
  );
  const cells = rays.map((all, cell) => {
    if (corners.includes(cell)) return CORNER;
    // On an edge some directions have nothing beyond, so fewer rows can trap the stone
    return all.some(ray => ray.length === 0) ? EDGE : 0;
  });
  return { cells, cornerOf };
}

const WEIGHTS: Record<number, Weights> = { 2: weigh(getGrid(2)), 3: weigh(getGrid(3)) };

interface Search {
  playerCount: number;
  grid: Grid;
  weights: Weights;
  stones: number[];
  empties: number;
  me: number;
  nodesLeft: number;
  isPastDeadline: () => boolean;
}

/** Worth of a cell to whoever holds it now */
function valueOf(weights: Weights, stones: number[], cell: number): number {
  const corner = weights.cornerOf[cell];
  return corner !== EMPTY && stones[corner] === EMPTY ? BESIDE_CORNER : weights.cells[cell];
}

/** Players who could trap something from this empty cell, as bits */
function whoCanPlace(rays: number[][], stones: number[]): number {
  let mask = 0;
  for (const ray of rays) {
    const first = ray.length > 1 ? stones[ray[0]] : EMPTY;
    if (first === EMPTY) continue;
    let isMixed = false;
    for (let n = 1; n < ray.length && stones[ray[n]] !== EMPTY; n++) {
      const stone = stones[ray[n]];
      if (stone !== first) isMixed = true;
      if (isMixed) mask |= 1 << stone;
    }
  }
  return mask;
}

/** No row through this cell can be closed any more: each one is full or starts at the stone */
function isSafe(rays: number[][], stones: number[]): boolean {
  const isFull = (ray: number[]) => ray.every(index => stones[index] !== EMPTY);
  const half = rays.length / 2;
  for (let d = 0; d < half; d++) {
    const ahead = rays[d];
    const behind = rays[d + half];
    if (ahead.length === 0 || behind.length === 0) continue;
    if (!isFull(ahead) || !isFull(behind)) return false;
  }
  return true;
}

/** How good the position is for `me`, whoever plays next */
function judge({ playerCount, grid, weights, stones, empties, me }: Search): number {
  const count = Math.max(0, 1 - empties / COUNT_FROM);
  const worth = [0, 0, 0];
  for (let cell = 0; cell < stones.length; cell++) {
    const player = stones[cell];
    if (player === EMPTY) {
      const mask = whoCanPlace(grid.rays[cell], stones);
      for (let p = 0; p < playerCount; p++) if (mask & (1 << p)) worth[p] += MOBILITY;
    } else {
      worth[player] += valueOf(weights, stones, cell) + count;
      if (isSafe(grid.rays[cell], stones)) worth[player] += SAFE;
    }
  }
  const rivals = worth[0] + worth[1] + worth[2] - worth[me];
  return worth[me] - rivals / (playerCount - 1);
}

/** Stones ahead of the best rival; behind is negative */
function countLead(stones: number[], me: number): number {
  const counts = [0, 0, 0];
  for (const stone of stones) if (stone !== EMPTY) counts[stone]++;
  return counts[me] - Math.max(...counts.filter((_, player) => player !== me));
}

/** Score of placing here, with `score` working out what follows */
function tryPlacement(
  search: Search,
  player: number,
  { cell, flips }: Placement,
  score: () => number
): number {
  const { stones } = search;
  const old = flips.map(index => stones[index]);
  stones[cell] = player;
  for (const index of flips) stones[index] = player;
  search.empties--;
  try {
    return score();
  } finally {
    stones[cell] = EMPTY;
    flips.forEach((index, i) => {
      stones[index] = old[i];
    });
    search.empties++;
  }
}

/** Likely good ones first, so that more of the rest can be left out */
function inOrder({ weights, stones }: Search, placements: Placement[]): Placement[] {
  return placements
    .map(placement => ({ placement, value: valueOf(weights, stones, placement.cell) }))
    .sort((a, b) => b.value - a.value || a.placement.flips.length - b.placement.flips.length)
    .map(({ placement }) => placement);
}

class OutOfTime extends Error {}

function lookAhead(
  search: Search,
  player: number,
  depth: number,
  alpha: number,
  beta: number,
  skips = 0
): number {
  const { playerCount, grid, stones, me } = search;
  if (skips === playerCount || search.empties === 0) {
    // Winning is best, then a draw; the lead settles the rest
    const lead = countLead(stones, me);
    return Math.sign(lead) * WIN_SCORE + lead;
  }
  if (depth === 0) return judge(search);
  const next = (player + 1) % playerCount;
  const placements = findPlacements(grid, stones, player);
  if (placements.length === 0) return lookAhead(search, next, depth, alpha, beta, skips + 1);

  if (search.nodesLeft-- <= 0 || search.isPastDeadline()) throw new OutOfTime();
  const isMe = player === me;
  let best = isMe ? -Infinity : Infinity;
  for (const placement of inOrder(search, placements)) {
    const score = tryPlacement(search, player, placement, () =>
      lookAhead(search, next, depth - 1, alpha, beta)
    );
    if (isMe) {
      best = Math.max(best, score);
      alpha = Math.max(alpha, score);
    } else {
      best = Math.min(best, score);
      beta = Math.min(beta, score);
    }
    if (alpha >= beta) break;
  }
  return best;
}

/** Play the rest once, everybody taking something sensible; 1 is a win for `me` */
function playOut(search: Search, player: number, random: () => number): number {
  const { playerCount, grid, weights, me } = search;
  const stones = [...search.stones];
  let empty = stones.flatMap((stone, cell) => (stone === EMPTY ? [cell] : []));
  for (let skips = 0; skips < playerCount && empty.length > 0; ) {
    let best: Placement | null = null;
    let bestScore = -Infinity;
    for (const cell of empty) {
      const flips = getFlips(grid, stones, player, cell);
      if (flips.length === 0) continue;
      const score = valueOf(weights, stones, cell) + flips.length + random() * PLAY_OUT_NOISE;
      if (score > bestScore) {
        best = { cell, flips };
        bestScore = score;
      }
    }
    search.nodesLeft--;
    if (best) {
      const { cell, flips } = best;
      stones[cell] = player;
      for (const index of flips) stones[index] = player;
      empty = empty.filter(index => index !== cell);
      skips = 0;
    } else {
      skips++;
    }
    player = (player + 1) % playerCount;
  }
  const lead = countLead(stones, me);
  return (Math.sign(lead) + 1) / 2 + lead * 0.002;
}

export function chooseAction(
  { playerCount, stones }: ReversiState,
  player: number,
  level: Level,
  { random, isPastDeadline }: Pick<ThinkingOptions, 'random' | 'isPastDeadline'>
): ReversiAction {
  const grid = getGrid(playerCount);
  const search: Search = {
    playerCount,
    grid,
    weights: WEIGHTS[playerCount],
    stones: [...stones],
    empties: stones.filter(stone => stone === EMPTY).length,
    me: player,
    nodesLeft: NODE_BUDGET,
    isPastDeadline,
  };
  const next = (player + 1) % playerCount;
  const placements = findPlacements(grid, search.stones, player);

  /** Best first; a later one that is only as good stays behind */
  const rank = (score: (placement: Placement, index: number) => number) =>
    placements
      .map((placement, index) => ({ placement, score: score(placement, index) }))
      .sort((a, b) => b.score - a.score)
      .map(({ placement }) => placement);
  const judgeAfter = (placement: Placement) =>
    tryPlacement(search, player, placement, () => lookAhead(search, next, 0, 0, 0));

  if (level === 'easy') {
    // Beginners take whatever turns the most stones
    return { cell: rank(({ flips }) => flips.length + random() * NOISE.easy)[0].cell };
  }
  if (level === 'normal') {
    return { cell: rank(placement => judgeAfter(placement) + random() * NOISE.normal)[0].cell };
  }

  placements.splice(0, placements.length, ...rank(judgeAfter));
  if (placements.length === 1) return { cell: placements[0].cell };

  if (playerCount === 3 && search.empties <= PLAY_OUT_FROM) {
    const wins = placements.map(() => 0);
    search.nodesLeft = PLAY_OUT_TURNS;
    while (search.nodesLeft > 0 && !isPastDeadline()) {
      placements.forEach((placement, i) => {
        wins[i] += tryPlacement(search, player, placement, () => playOut(search, next, random));
      });
    }
    return { cell: rank((_, i) => wins[i])[0].cell };
  }

  const deepest =
    playerCount === 2 && search.empties <= ENDGAME
      ? search.empties
      : MAX_DEPTH[playerCount as 2 | 3];
  try {
    for (let depth = 1; depth <= deepest; depth++) {
      let alpha = -Infinity;
      const ranked = rank(placement => {
        const score = tryPlacement(search, player, placement, () =>
          lookAhead(search, next, depth, alpha - SAME_SCORE, Infinity)
        );
        alpha = Math.max(alpha, score);
        return score + random() * SAME_SCORE;
      });
      placements.splice(0, placements.length, ...ranked);
    }
  } catch (error) {
    if (!(error instanceof OutOfTime)) throw error;
  }
  return { cell: placements[0].cell };
}
