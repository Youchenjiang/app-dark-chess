/**
 * Rules of Reversi for three colours, or the usual two
 *
 * A stone is placed so that it traps a row of other colours between itself and another stone of
 * its own; the whole row turns, whatever mix of colours it holds. Who cannot do that is skipped.
 * A colour that has lost every stone may put one beside any stone, so nobody is ever out. Once
 * nobody can place, the most stones wins; level at the top is a draw.
 *
 * Every action fills a cell, so a game always ends.
 */

import type { GameEngine } from '../types';
import { Grid, createGrid } from './grid';

export const EMPTY = -1;

export interface ReversiAction {
  cell: number;
}

export interface ReversiState {
  playerCount: number;
  /** What is on each cell: a player, or EMPTY */
  stones: number[];
  /** Whose turn it is, or null once the game is over */
  turn: number | null;
  /** The latest stone, or null at the start */
  last: {
    player: number;
    cell: number;
    /** Stones that turned */
    flipped: number[];
    /** Players passed over afterwards, because they had nowhere to go */
    skipped: number[];
  } | null;
}

/** The game everyone knows */
const TWO_SIZE = 8;
const TWO_START = [
  [1, 0],
  [0, 1],
];
/** Every colour once in each row and column; the 72 empty cells are 24 turns each */
const THREE_SIZE = 9;
const THREE_START = [
  [0, 1, 2],
  [1, 2, 0],
  [2, 0, 1],
];

const GRIDS: Record<number, Grid> = { 2: createGrid(TWO_SIZE), 3: createGrid(THREE_SIZE) };

export const getGrid = (playerCount: number): Grid => GRIDS[playerCount];

/** Stones that turn when this player places here; empty when nothing is trapped */
export function getFlips(grid: Grid, stones: number[], player: number, cell: number): number[] {
  const flips: number[] = [];
  if (stones[cell] !== EMPTY) return flips;
  for (const ray of grid.rays[cell]) {
    let n = 0;
    while (n < ray.length && stones[ray[n]] !== EMPTY && stones[ray[n]] !== player) n++;
    if (n === 0 || n === ray.length || stones[ray[n]] === EMPTY) continue;
    for (let i = 0; i < n; i++) flips.push(ray[i]);
  }
  return flips;
}

export interface Placement {
  cell: number;
  flips: number[];
}

/** Everywhere this player may place */
export function findPlacements(grid: Grid, stones: number[], player: number): Placement[] {
  const placements: Placement[] = [];
  for (let cell = 0; cell < stones.length; cell++) {
    const flips = getFlips(grid, stones, player, cell);
    if (flips.length > 0) placements.push({ cell, flips });
  }
  if (placements.length > 0 || stones.includes(player)) return placements;
  // Back from nothing: beside any stone
  return stones.flatMap((stone, cell) =>
    stone === EMPTY && grid.neighbours[cell].some(n => stones[n] !== EMPTY)
      ? [{ cell, flips: [] }]
      : []
  );
}

/** Stones of each player */
export function countStones({ playerCount, stones }: ReversiState): number[] {
  return Array.from({ length: playerCount }, (_, p) => stones.filter(s => s === p).length);
}

export const engine: GameEngine<ReversiState, ReversiAction> = {
  start(playerCount) {
    const { size } = getGrid(playerCount);
    const middle = playerCount === 2 ? TWO_START : THREE_START;
    const edge = (size - middle.length) / 2;
    const stones: number[] = new Array(size * size).fill(EMPTY);
    middle.forEach((row, y) =>
      row.forEach((player, x) => {
        stones[(edge + y) * size + edge + x] = player;
      })
    );
    return { playerCount, stones, turn: 0, last: null };
  },

  playersToAct: ({ turn }) => (turn === null ? [] : [turn]),

  legalActions({ playerCount, stones, turn }, player) {
    if (player !== turn) return [];
    return findPlacements(getGrid(playerCount), stones, player).map(({ cell }) => ({ cell }));
  },

  apply(state, player, { cell }) {
    const { playerCount, turn } = state;
    const grid = getGrid(playerCount);
    const placement =
      player === turn && findPlacements(grid, state.stones, player).find(p => p.cell === cell);
    if (!placement) throw new Error('Illegal placement');

    const stones = [...state.stones];
    for (const index of [cell, ...placement.flips]) stones[index] = player;

    const skipped: number[] = [];
    for (let i = 1; i <= playerCount; i++) {
      const next = (player + i) % playerCount;
      if (findPlacements(grid, stones, next).length > 0) {
        return {
          playerCount,
          stones,
          turn: next,
          last: { player, cell, flipped: placement.flips, skipped },
        };
      }
      skipped.push(next);
    }
    // Nobody can go on, so nobody was passed over
    return {
      playerCount,
      stones,
      turn: null,
      last: { player, cell, flipped: placement.flips, skipped: [] },
    };
  },

  result(state) {
    if (state.turn !== null) return null;
    const counts = countStones(state);
    const most = Math.max(...counts);
    const leaders = counts.flatMap((count, player) => (count === most ? [player] : []));
    const score = [...counts].sort((a, b) => b - a).join('：');
    return leaders.length === 1
      ? { winner: leaders[0], reason: `最多子，${score}` }
      : { winner: null, reason: `一樣多，${score}` };
  },

  isOut: () => false,
  viewFor: state => state,
  revealed: () => false,
};
