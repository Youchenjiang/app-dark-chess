/**
 * Every reason a rule set gives for refusing a move or capture, plus board helpers at the edges
 */

import { createInitialMatch } from '../../../../src/core/BoardGenerator';
import {
  countPiecesBetween,
  getLineIndices,
  getStraightLineIndices,
  indexToRowCol,
  isAdjacent,
  isInStraightLine,
  rowColToIndex,
} from '../../../../src/core/boardUtils';
import { GAME_MODES } from '../../../../src/core/GameModes';
import { GameMode, Match, Piece } from '../../../../src/core/types';

const cases: [GameMode, string, string][] = [
  [GAME_MODES.classic, 'red', 'black'],
  [GAME_MODES.threeKingdoms, 'team-a', 'team-b'],
];

describe.each(cases)('$name rejections', (mode, own, enemy) => {
  const piece = (factionId: string, isRevealed = true): Piece => ({
    id: `${factionId}-${isRevealed}`,
    type: 'Pawn',
    factionId,
    isRevealed,
    isDead: false,
  });

  // 0 own, 1 enemy, 2 own face down, 3 enemy face down, 4 and 5 own, rest empty
  const match = (extra: Partial<Match> = {}): Match => {
    const board = new Array(mode.boardSize).fill(null);
    board[0] = piece(own);
    board[1] = piece(enemy);
    board[2] = piece(own, false);
    board[3] = piece(enemy, false);
    board[4] = piece(own);
    board[5] = piece(own);
    return {
      ...createInitialMatch(mode),
      status: 'in-progress',
      playerFactionMap: Object.fromEntries(
        createInitialMatch(mode).activeFactions.map((id, player) => [player, id])
      ),
      board,
      ...extra,
    };
  };
  const { ruleSet, boardSize } = mode;

  it.each([
    ['the match has ended', { status: 'ended' as const }, 0, 10, 'Match already ended'],
    ['the player has no side', { playerFactionMap: { 0: null } }, 0, 10, 'Must flip a piece first'],
    ['a position is off the board', {}, 0, boardSize, 'Invalid indices'],
    ['there is no piece', {}, 10, 11, 'No piece at source index'],
    ['the piece is face down', {}, 2, 10, 'Piece not revealed'],
    ['the piece is not theirs', {}, 1, 10, "Not current faction's turn"],
    ['another piece is there', {}, 0, mode.gridDimensions.cols, 'Destination not empty'],
  ])('should refuse a move when %s', (_why, extra, from, to, error) => {
    expect(ruleSet.validateMove(match(extra), from, to)).toEqual({ isValid: false, error });
  });

  it.each([
    ['the match has ended', { status: 'ended' as const }, 0, 1, 'Match already ended'],
    ['the player has no side', { playerFactionMap: { 0: null } }, 0, 1, 'Must flip a piece first'],
    ['a position is off the board', {}, -1, 1, 'Invalid indices'],
    ['there is no attacker', {}, 10, 1, 'No piece at attacker index'],
    ['the attacker is face down', {}, 2, 1, 'Attacker not revealed'],
    ['the attacker is not theirs', {}, 1, 0, "Not current faction's turn"],
    ['there is nothing to take', {}, 0, 10, 'No piece at target index'],
    ['the target is face down', {}, 0, 3, 'Target not revealed'],
    ['the target is on the same side', {}, 0, 4, 'Target is own piece'],
  ])('should refuse a capture when %s', (_why, extra, from, to, error) => {
    expect(ruleSet.validateCapture(match(extra), from, to)).toEqual({ isValid: false, error });
  });

  it('should refuse a capture out of reach', () => {
    const far = match();
    far.board[boardSize - 1] = piece(enemy);
    expect(ruleSet.validateCapture(far, 0, boardSize - 1).error).toMatch(/adjacent|Illegal/);
  });

  it('should only list flips for a player without a side', () => {
    const unassigned = match({ playerFactionMap: { 0: null }, status: 'waiting-first-flip' });
    unassigned.board[1] = null;
    expect(ruleSet.getLegalMoves(unassigned)).toEqual({ flips: [2, 3], moves: [], captures: [] });
  });

  it('should list no actions once the match has ended', () => {
    expect(ruleSet.getLegalMoves(match({ status: 'ended' }))).toEqual({
      flips: [],
      moves: [],
      captures: [],
    });
  });

  it('should have no neighbours off the board', () => {
    expect(ruleSet.getAdjacentIndices(-1, boardSize)).toEqual([]);
  });
});

it('should refuse to set up a mode it does not know', () => {
  expect(() => createInitialMatch({ ...GAME_MODES.classic, id: 'chess' })).toThrow(
    'Unknown game mode: chess'
  );
});

describe('Classic board helpers', () => {
  it('should reject positions off the board', () => {
    expect(() => indexToRowCol(32)).toThrow('Invalid board index');
    expect(() => rowColToIndex(8, 0)).toThrow('Invalid board coordinates');
    expect(isAdjacent(-1, 0)).toBe(false);
    expect(isInStraightLine(0, 32)).toBe(false);
    expect(getLineIndices(0, 32)).toEqual([]);
    expect(getStraightLineIndices(-1)).toEqual([]);
  });

  it('should list what lies between two positions on a line, and nothing off a line', () => {
    expect(getLineIndices(0, 3)).toEqual([1, 2]);
    expect(getLineIndices(12, 0)).toEqual([8, 4]);
    expect(getLineIndices(0, 10)).toEqual([5]);
    expect(getLineIndices(0, 6)).toEqual([]);
    expect(countPiecesBetween(new Array(32).fill(null), 0, 3)).toBe(0);
  });
});
