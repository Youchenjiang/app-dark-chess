/**
 * The computer opponent has to agree with the rules, answer in time and see what is plain to see
 */

import {
  LevelSettings,
  Position,
  chooseAction,
  think,
} from '../../../src/games/three-xiangqi/computer';
import {
  CHARIOT,
  EMPTY,
  GENERAL,
  HORSE,
  SOLDIER,
  XiangqiState,
  engine,
  fingerprint,
  nextSide,
  toCell,
} from '../../../src/games/three-xiangqi/engine';
import { toIndex as at } from '../../../src/games/three-xiangqi/geometry';
import { createRandom } from '../checkGame';

const FREE = { isPastDeadline: () => false, recent: [] };
const THOROUGH: LevelSettings = { maxDepth: 3, nodeBudget: 20000, captureDepth: 4, noise: 0 };

function place(sides: number, pieces: number[][], turn = 0): XiangqiState {
  const board = new Array<number>(sides * 45).fill(EMPTY);
  pieces.forEach(([owner, kind, side, row, file]) => {
    board[at(side, row, file)] = toCell(owner, owner, kind);
  });
  return { ...engine.start(sides, Math.random), board, turn, seen: [fingerprint(board, turn)] };
}

/** Positions from random games, some with a side knocked out */
function samples(sides: number, seeds: number): XiangqiState[] {
  const found: XiangqiState[] = [];
  for (let seed = 1; seed <= seeds; seed++) {
    const random = createRandom(seed);
    let state = engine.start(sides, random);
    for (let turn = 0; !state.result; turn++) {
      if (turn % 23 === 0) found.push(state);
      const actions = engine.legalActions(state, state.turn);
      state = engine.apply(state, state.turn, actions[Math.floor(random() * actions.length)]);
    }
  }
  return found;
}

describe.each([[2], [3]])('the search with %i sides', sides => {
  it('should know the same moves as the rules, and take every move back', () => {
    samples(sides, 4).forEach(state => {
      const position = new Position(state);
      const side = state.turn;
      const moves: number[] = [];
      position.moves(side, false, moves);
      const captures: number[] = [];
      position.moves(side, true, captures);
      const before = [...position.board];
      const worth = [...position.worth];
      const key = position.key(true);
      const wasInCheck = position.checkerOf(side) >= 0;

      const legal = moves.filter(move => {
        const isRisky = wasInCheck || position.isRisky(move, side);
        const taken = position.play(move);
        const isSafe = position.checkerOf(side) < 0;
        position.undo(move, taken);
        // A move that is called harmless has to be
        if (!isRisky) expect(isSafe).toBe(true);
        return isSafe;
      });
      const listed = engine.legalActions({ ...state, seen: [] }, side);
      expect(legal.sort((a, b) => a - b)).toEqual(
        listed.map(({ from, to }) => from * 256 + to).sort((a, b) => a - b)
      );
      expect(captures.sort()).toEqual(
        moves.filter(move => position.board[move % 256] !== EMPTY).sort()
      );
      expect(position.board).toEqual(before);
      expect(position.key(true)).toBe(key);
      expect(position.key(false)).not.toBe(key);
      position.worth.forEach((value, i) => expect(value).toBeCloseTo(worth[i]));
    });
  });
});

describe('what the computer sees', () => {
  const random = createRandom(3);

  it('should mate in one, also with a rival looking on', () => {
    const pieces = [
      [0, GENERAL, 0, 0, 4],
      [0, SOLDIER, 0, 3, 4],
      [1, GENERAL, 1, 0, 3],
      [0, CHARIOT, 1, 1, 8],
      [0, CHARIOT, 0, 4, 8],
    ];
    const duel = place(2, pieces);
    const last = chooseAction(duel, 0, 'hard', { random, ...FREE });
    expect(engine.apply(duel, 0, last).result?.winner).toBe(0);
    const third = [
      [2, GENERAL, 2, 0, 4],
      [2, SOLDIER, 2, 3, 4],
      [2, CHARIOT, 2, 0, 0],
    ];
    const after = engine.apply(
      place(3, [...pieces, ...third]),
      0,
      think(place(3, [...pieces, ...third]), 0, THOROUGH, { random, ...FREE }).action
    );
    expect(after.fallen).toEqual([{ side: 1, heir: 0 }]);
  });

  it('should not mind a mate between its rivals more than it has to', () => {
    // Side 2 is one move from mating side 1, and gets the pieces
    const state = place(3, [
      [0, GENERAL, 0, 0, 4],
      [0, SOLDIER, 0, 3, 4],
      [0, CHARIOT, 0, 0, 0],
      [1, GENERAL, 1, 0, 3],
      [2, GENERAL, 2, 0, 4],
      [2, SOLDIER, 2, 3, 4],
      [2, CHARIOT, 1, 1, 8],
      [2, CHARIOT, 1, 0, 0],
    ]);
    const { action } = think(state, 0, THOROUGH, { random, ...FREE });
    expect(engine.legalActions(state, 0)).toContainEqual(action);
  });

  it('should get out of a mate that is one move away', () => {
    // Two chariots of side 0 are about to close in on side 1
    const state = place(
      2,
      [
        [0, GENERAL, 0, 0, 4],
        [0, SOLDIER, 0, 3, 4],
        [1, GENERAL, 1, 0, 3],
        [0, CHARIOT, 1, 1, 8],
        [0, CHARIOT, 0, 4, 8],
        [1, CHARIOT, 1, 3, 1],
      ],
      1
    );
    const after = engine.apply(state, 1, think(state, 1, THOROUGH, { random, ...FREE }).action);
    engine
      .legalActions(after, 0)
      .forEach(action => expect(engine.apply(after, 0, action).result).toBeNull());
  });

  it('should take what is free and leave what is guarded', () => {
    const base = [
      [0, GENERAL, 0, 0, 3],
      [1, GENERAL, 1, 0, 3],
      [2, GENERAL, 2, 0, 3],
      [0, CHARIOT, 0, 4, 0],
      [2, HORSE, 2, 2, 8],
    ];
    const free = place(3, base);
    expect(chooseAction(free, 0, 'normal', { random: () => 0, ...FREE })).toEqual({
      from: at(0, 4, 0),
      to: at(2, 2, 8),
    });
    const guarded = place(3, [...base, [2, CHARIOT, 2, 2, 0]]);
    expect(chooseAction(guarded, 0, 'normal', { random: () => 0, ...FREE })).not.toEqual({
      from: at(0, 4, 0),
      to: at(2, 2, 8),
    });
  });

  it('should answer at once when there is no time', () => {
    const state = engine.start(3, random);
    const thought = think(state, 0, 'hard', { random, isPastDeadline: () => true });
    expect(engine.legalActions(state, 0)).toContainEqual(thought.action);
    expect(thought.nodes).toBeLessThan(100);
    expect(thought.depth).toBe(0);
  });

  it('should rather not repeat a position', () => {
    const state = engine.start(2, random);
    const { action } = think(state, 0, THOROUGH, { random: () => 0, ...FREE });
    const board = [...state.board];
    board[action.to] = board[action.from];
    board[action.from] = EMPTY;
    const seen = [...state.seen, fingerprint(board, nextSide(state, 0))];
    const other = think({ ...state, seen }, 0, THOROUGH, { random: () => 0, ...FREE });
    expect(other.action).not.toEqual(action);
  });
});
