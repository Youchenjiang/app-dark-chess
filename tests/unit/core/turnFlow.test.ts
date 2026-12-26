/**
 * Turn order, eliminations, draws and endings across flips, moves and captures
 */

import {
  checkWinCondition,
  executeCapture,
  executeFlip,
  executeMove,
  getPieceReach,
  validateMove,
} from '../../../src/core/GameEngine';
import { createInitialMatch } from '../../../src/core/BoardGenerator';
import { chooseComputerAction } from '../../../src/core/ComputerPlayer';
import { GAME_MODES } from '../../../src/core/GameModes';
import { getPieceGlyph } from '../../../src/core/glyphs';
import { useGameStore } from '../../../src/store/gameStore';
import { Match, Piece, PieceType } from '../../../src/core/types';

let nextId = 0;
const piece = (type: PieceType, factionId: string, isRevealed = true): Piece => ({
  id: `p${nextId++}`,
  type,
  factionId,
  isRevealed,
  isDead: false,
});

/** Three Kingdoms match in progress: P1 green, P2 red, P3 black */
const threeKingdoms = (pieces: Record<number, Piece>, overrides: Partial<Match> = {}): Match => {
  const match = createInitialMatch(GAME_MODES.threeKingdoms);
  const board = new Array(45).fill(null);
  Object.entries(pieces).forEach(([index, p]) => (board[Number(index)] = p));
  return {
    ...match,
    status: 'in-progress',
    playerFactionMap: { 0: 'team-a', 1: 'team-b', 2: 'team-c' },
    board,
    ...overrides,
  };
};

const classic = (pieces: Record<number, Piece>, overrides: Partial<Match> = {}): Match => {
  const match = createInitialMatch(GAME_MODES.classic);
  const board = new Array(32).fill(null);
  Object.entries(pieces).forEach(([index, p]) => (board[Number(index)] = p));
  return {
    ...match,
    status: 'in-progress',
    playerFactionMap: { 0: 'red', 1: 'black' },
    board,
    ...overrides,
  };
};

describe('Three Kingdoms turn flow', () => {
  it('should skip an eliminated player on every later turn', () => {
    let match = threeKingdoms({
      0: piece('King', 'team-a'),
      1: piece('Horse', 'team-b'), // Red's last piece
      40: piece('Rook', 'team-c'),
      44: piece('Pawn', 'team-a', false),
    });

    match = executeCapture(match, 0, 1);
    expect(match.activeFactions).toEqual(['team-a', 'team-c']);
    expect(match.lastAction?.eliminatedFactionIds).toEqual(['team-b']);
    expect(match.currentPlayerIndex).toBe(2);

    match = executeMove(match, 40, 41);
    expect(match.currentPlayerIndex).toBe(0);

    match = executeMove(match, 1, 0);
    expect(match.currentPlayerIndex).toBe(2);

    match = executeFlip(match, 44);
    expect(match.currentPlayerIndex).toBe(0);
    expect(match.activeFactions[match.currentFactionIndex]).toBe('team-a');
  });

  it('should let the last auto-assigned player move their own piece at once', () => {
    let match = createInitialMatch(GAME_MODES.threeKingdoms);
    const board = new Array(45).fill(null);
    board[0] = piece('King', 'team-a', false);
    board[44] = piece('Rook', 'team-c', false);
    board[4] = piece('Rook', 'team-b', false);
    match = { ...match, board };

    match = executeFlip(match, 0);
    match = executeFlip(match, 44); // P2 takes black, P3 receives red
    expect(match.playerFactionMap).toEqual({ 0: 'team-a', 1: 'team-c', 2: 'team-b' });
    expect(match.status).toBe('in-progress');
    expect(match.currentPlayerIndex).toBe(2);
    expect(match.activeFactions[match.currentFactionIndex]).toBe('team-b');
  });

  it('should let an assigned player move while others are still picking sides', () => {
    const board = new Array(45).fill(null);
    board[0] = piece('Rook', 'team-b');
    board[1] = piece('Pawn', 'team-a', false);
    let match: Match = {
      ...createInitialMatch(GAME_MODES.threeKingdoms),
      board,
      currentPlayerIndex: 2,
      playerFactionMap: { 0: 'team-b', 1: null, 2: null },
    };
    board[2] = piece('Horse', 'team-b', false);

    match = executeFlip(match, 2); // P3 flips a taken side and stays unassigned
    expect(match.playerFactionMap[2]).toBeNull();
    expect(match.currentPlayerIndex).toBe(0);
    expect(validateMove(match, 0, 5).isValid).toBe(true);
  });

  it('should use one count per move and reset it on a capture', () => {
    let match = threeKingdoms({
      0: piece('King', 'team-a'),
      20: piece('Rook', 'team-b'),
      44: piece('Rook', 'team-c'),
    });
    match = executeMove(match, 0, 1);
    expect(match.movesWithoutCapture).toBe(59);
    match = executeMove(match, 20, 24);
    expect(match.movesWithoutCapture).toBe(58);
    match = executeCapture(match, 44, 24);
    expect(match.movesWithoutCapture).toBe(60);
  });

  it.each([
    ['move', (m: Match) => executeMove(m, 0, 1)],
    ['flip', (m: Match) => executeFlip(m, 30)],
  ])('should end in a draw when the last count is used by a %s', (_name, act) => {
    const match = act(
      threeKingdoms(
        {
          0: piece('King', 'team-a'),
          30: piece('Horse', 'team-b', false),
          44: piece('Rook', 'team-c'),
        },
        { movesWithoutCapture: 1 }
      )
    );
    expect(match).toMatchObject({ status: 'ended', winner: null, endReason: 'draw' });
  });

  it('should give the win to whoever captured the most when the count runs out', () => {
    const captured = (count: number) => Array.from({ length: count }, () => piece('Pawn', 'x'));
    const run = (
      a: number,
      b: number,
      c: number,
      activeFactions = ['team-a', 'team-b', 'team-c']
    ) =>
      executeMove(
        threeKingdoms(
          {
            0: piece('King', 'team-a'),
            30: piece('Horse', 'team-b'),
            44: piece('Rook', 'team-c'),
          },
          {
            movesWithoutCapture: 1,
            activeFactions,
            capturedByFaction: {
              'team-a': captured(a),
              'team-b': captured(b),
              'team-c': captured(c),
            },
          }
        ),
        0,
        1
      );
    expect(run(2, 5, 3)).toMatchObject({
      status: 'ended',
      winner: 'team-b',
      endReason: 'most-captures',
    });
    expect(run(2, 5, 5)).toMatchObject({ winner: null, endReason: 'draw' });
    expect(run(2, 5, 1, ['team-a', 'team-c'])).toMatchObject({ winner: 'team-a' }); // B is out
  });

  it('should end a classic game in a draw, whoever captured more', () => {
    const capturedByFaction = { red: [piece('Pawn', 'black')], black: [] };
    const start = classic(
      { 0: piece('King', 'red'), 20: piece('Rook', 'black'), 21: piece('Pawn', 'red') },
      { movesWithoutCapture: 2, capturedByFaction }
    );
    const last = executeMove(start, 0, 1);
    expect(last.status).toBe('in-progress');
    expect(executeMove(last, 20, 24)).toMatchObject({
      status: 'ended',
      winner: null,
      endReason: 'draw',
    });
    // A capture with the last action starts the count again
    expect(executeCapture(last, 20, 21)).toMatchObject({
      status: 'in-progress',
      movesWithoutCapture: 60,
    });
  });

  it('should play on without a limit from a position saved before there was one', () => {
    const pieces = {
      0: piece('King', 'red'),
      20: piece('Rook', 'black'),
      21: piece('Pawn', 'red'),
    };
    const match = executeMove(classic(pieces, { movesWithoutCapture: null }), 0, 1);
    expect(match.movesWithoutCapture).toBeNull();
    expect(chooseComputerAction(match, 'easy').type).toBeTruthy();
    expect(executeCapture(match, 20, 21).movesWithoutCapture).toBeNull();
  });

  // Red's diagonals all land on red pieces, so red has nothing to play
  const stuckRed = () => ({
    0: piece('Guard', 'team-b'),
    6: piece('Minister', 'team-b'),
    18: piece('Minister', 'team-b'),
    26: piece('Minister', 'team-b'),
    38: piece('Minister', 'team-b'),
  });

  it('should knock out a player who has no legal action and play on', () => {
    const match = executeMove(
      threeKingdoms({
        ...stuckRed(),
        44: piece('King', 'team-a'),
        40: piece('Rook', 'team-c'),
      }),
      44,
      43
    );
    expect(match.status).toBe('in-progress');
    expect(match.activeFactions).toEqual(['team-a', 'team-c']);
    expect(match.lastAction?.eliminatedFactionIds).toEqual(['team-b']);
    expect(match.currentPlayerIndex).toBe(2);
  });

  it('should not knock a stuck player out again when their last piece is captured', () => {
    const match = executeCapture(
      threeKingdoms(
        {
          0: piece('King', 'team-a'),
          4: piece('Guard', 'team-b'),
          44: piece('Rook', 'team-c'),
        },
        { activeFactions: ['team-a', 'team-c'] }
      ),
      0,
      4
    );
    expect(match.status).toBe('in-progress');
    expect(match.lastAction?.eliminatedFactionIds).toEqual([]);
    expect(match.activeFactions).toEqual(['team-a', 'team-c']);
  });

  it('should end the match when the stuck player was the last opponent', () => {
    const match = executeMove(
      threeKingdoms(
        { ...stuckRed(), 44: piece('King', 'team-a') },
        { activeFactions: ['team-a', 'team-b'] }
      ),
      44,
      43
    );
    expect(match).toMatchObject({ status: 'ended', winner: 'team-a', endReason: 'stalemate' });
  });

  it('should declare the last faction standing the winner', () => {
    const match = executeCapture(
      threeKingdoms(
        { 0: piece('King', 'team-a'), 4: piece('Rook', 'team-c') },
        { activeFactions: ['team-a', 'team-c'] }
      ),
      0,
      4
    );
    expect(match).toMatchObject({ status: 'ended', winner: 'team-a', endReason: 'elimination' });
  });

  it('should slide the cannon any distance but not through pieces', () => {
    const match = threeKingdoms(
      { 0: piece('Cannon', 'team-b'), 4: piece('Pawn', 'team-a'), 44: piece('Rook', 'team-c') },
      { currentPlayerIndex: 1, currentFactionIndex: 1 }
    );
    expect(validateMove(match, 0, 3).isValid).toBe(true);
    expect(validateMove(match, 0, 40).isValid).toBe(true);
    match.board[2] = piece('Pawn', 'team-a');
    expect(validateMove(match, 0, 3).isValid).toBe(false);
    expect(validateMove(match, 0, 6).isValid).toBe(false);
  });
});

describe('getPieceReach', () => {
  it('should tell where any side could go, whoever is playing', () => {
    const match = threeKingdoms(
      {
        0: piece('King', 'team-a'),
        2: piece('Rook', 'team-b'),
        7: piece('Pawn', 'team-c', false),
      },
      { status: 'waiting-first-flip', playerFactionMap: { 0: null, 1: null, 2: null } }
    );
    expect(getPieceReach(match, 2)).toEqual({ moves: [1, 3, 4], captures: [0] });
    expect(getPieceReach(match, 7)).toEqual({ moves: [], captures: [] });
    expect(getPieceReach(match, 9)).toEqual({ moves: [], captures: [] });
    expect(getPieceReach({ ...match, status: 'ended' }, 2)).toEqual({ moves: [], captures: [] });
  });
});

describe('Classic endings', () => {
  it('should not call a player stuck before sides are known', () => {
    const match = classic({ 0: piece('Rook', 'red') }, { status: 'waiting-first-flip' });
    expect(checkWinCondition(match)).toEqual({ hasEnded: false });
  });

  it('should end when the last enemy piece is captured', () => {
    const match = executeCapture(
      classic({ 0: piece('Rook', 'red'), 1: piece('Pawn', 'black') }),
      0,
      1
    );
    expect(match).toMatchObject({ status: 'ended', winner: 'red', endReason: 'capture-all' });
  });

  it('should end when the captured count reaches a full set', () => {
    const captured = Array.from({ length: 15 }, () => piece('Pawn', 'black'));
    const match = executeCapture(
      classic(
        { 0: piece('Rook', 'red'), 1: piece('Pawn', 'black'), 9: piece('Pawn', 'black') },
        { capturedByFaction: { red: captured, black: [] } }
      ),
      0,
      1
    );
    expect(match).toMatchObject({ status: 'ended', winner: 'red', endReason: 'capture-all' });
  });

  it('should give the win to the opponent of a stuck player', () => {
    const match = executeMove(
      classic(
        {
          0: piece('Pawn', 'red'),
          1: piece('Guard', 'black'),
          4: piece('Guard', 'black'),
          31: piece('Rook', 'black'),
        },
        { currentPlayerIndex: 1, currentFactionIndex: 1 }
      ),
      31,
      30
    );
    expect(match).toMatchObject({ status: 'ended', winner: 'black', endReason: 'stalemate' });
  });
});

describe('Piece characters', () => {
  it('should give the Generals Army both generals and both kinds of soldiers', () => {
    const { board } = createInitialMatch(GAME_MODES.threeKingdoms);
    const glyphs = board
      .filter((p): p is Piece => p !== null && p.factionId === 'team-a')
      .map(getPieceGlyph)
      .sort()
      .join('');
    expect(glyphs).toBe([...'帥將兵兵兵兵兵卒卒卒卒卒'].sort().join(''));
  });

  it('should fall back on the faction when no character is stored', () => {
    expect(getPieceGlyph(piece('Minister', 'red'))).toBe('相');
    expect(getPieceGlyph(piece('Minister', 'team-b'))).toBe('相');
    expect(getPieceGlyph(piece('Minister', 'team-c'))).toBe('象');
  });
});

describe('Store errors', () => {
  it('should report an action without a match and an illegal action without changing the match', () => {
    useGameStore.setState({ match: null });
    useGameStore.getState().flipPiece(0);
    expect(useGameStore.getState().error).toBe('No match in progress');

    const match = classic({ 0: piece('Rook', 'red'), 9: piece('Pawn', 'black') });
    useGameStore.setState({ match, error: null });
    useGameStore.getState().movePiece(0, 8);
    expect(useGameStore.getState().error).toBe('Destination not adjacent');
    expect(useGameStore.getState().match).toBe(match);
  });
});
