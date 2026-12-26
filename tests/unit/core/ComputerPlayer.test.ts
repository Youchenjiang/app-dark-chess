/**
 * Computer opponent: legal, fair, sees captures and threats, and stronger at higher levels
 */

import {
  chooseComputerAction,
  ComputerLevel,
  listSearchMoves,
} from '../../../src/core/ComputerPlayer';
import { createInitialMatch } from '../../../src/core/BoardGenerator';
import { executeAction, getLegalMoves } from '../../../src/core/GameEngine';
import { GAME_MODES } from '../../../src/core/GameModes';
import { Board, GameMode, Match, Piece, PieceType } from '../../../src/core/types';

function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

let nextId = 0;
const piece = (type: PieceType, factionId: string, isRevealed = true): Piece => ({
  id: `p${nextId++}`,
  type,
  factionId,
  isRevealed,
  isDead: false,
});

function position(mode: GameMode, pieces: Record<number, Piece>, extra: Partial<Match> = {}) {
  const board: Board = new Array(mode.boardSize).fill(null);
  Object.entries(pieces).forEach(([index, p]) => (board[Number(index)] = p));
  return {
    ...createInitialMatch(mode),
    status: 'in-progress' as const,
    playerFactionMap:
      mode.id === 'classic' ? { 0: 'red', 1: 'black' } : { 0: 'team-a', 1: 'team-b', 2: 'team-c' },
    board,
    ...extra,
  } as Match;
}

const realRandom = Math.random;
afterEach(() => {
  Math.random = realRandom;
});

const sorted = (moves: { fromIndex: number; toIndex: number }[]) =>
  moves.map(m => `${m.fromIndex}-${m.toIndex}`).sort();

describe.each([GAME_MODES.threeKingdoms, GAME_MODES.classic])('In $name', mode => {
  it('should search exactly the moves the rules allow', () => {
    let compared = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const random = (Math.random = createRandom(seed));
      let match = createInitialMatch(mode);
      for (let turn = 0; turn < 120 && match.status !== 'ended'; turn++) {
        const legal = getLegalMoves(match);
        if (match.playerFactionMap[match.currentPlayerIndex] !== null) {
          const expected = sorted([...legal.moves, ...legal.captures]);
          const found = sorted(listSearchMoves(match));
          if (found.join() !== expected.join()) expect(found).toEqual(expected);
          compared += found.length;
        }
        match = executeAction(match, chooseComputerAction(match, 'easy', { random }));
      }
    }
    expect(compared).toBeGreaterThan(1500);
  });

  it.each<ComputerLevel>(['easy', 'normal', 'hard'])('should finish games at level %s', level => {
    const random = (Math.random = createRandom(5));
    let match = createInitialMatch(mode);
    const boards: Board[] = [];
    for (let turn = 0; turn < 34 && match.status !== 'ended'; turn++) {
      const recentBoards = boards.slice(-12);
      const action = chooseComputerAction(match, level, { random, recentBoards });
      boards.push(match.board);
      match = executeAction(match, action); // Throws if the action is illegal
    }
    expect(match.turnCount).toBeGreaterThanOrEqual(34);
  });

  it('should not look at what is under a face-down piece', () => {
    for (let seed = 1; seed <= 4; seed++) {
      Math.random = createRandom(seed);
      let match = createInitialMatch(mode);
      for (let turn = 0; turn < 12; turn++) {
        match = executeAction(match, chooseComputerAction(match, 'easy'));
      }
      // Same position to the eye, with the hidden pieces in the opposite order
      const hidden = match.board.filter(p => p !== null && !p.isRevealed);
      const swapped = {
        ...match,
        board: match.board.map(p => (p !== null && !p.isRevealed ? hidden.pop()! : p)),
      };
      const choose = (m: Match) =>
        chooseComputerAction(m, 'hard', { random: createRandom(seed), recentBoards: [] });
      expect(choose(swapped)).toEqual(choose(match));
    }
  });
});

describe('Judgement', () => {
  const calm = { random: () => 0 };

  it('should take a free piece', () => {
    const match = position(GAME_MODES.threeKingdoms, {
      0: piece('King', 'team-a'),
      4: piece('Rook', 'team-b'),
      44: piece('Guard', 'team-c'),
    });
    expect(chooseComputerAction(match, 'normal', calm)).toEqual({
      type: 'capture',
      fromIndex: 0,
      toIndex: 4,
    });
  });

  it('should know what it flips only when it peeks', () => {
    // Either flip lands next to the black rook: bad for red's own rook, fine for green's king
    const match = position(
      GAME_MODES.threeKingdoms,
      {
        22: piece('Rook', 'team-c'),
        21: piece('Rook', 'team-b', false),
        23: piece('King', 'team-a', false),
        0: piece('Pawn', 'team-a'),
      },
      { currentPlayerIndex: 1, currentFactionIndex: 1 }
    );
    const flipped = (peeks: boolean) =>
      Array.from({ length: 30 }, (_, seed) => {
        const random = createRandom(seed * 7919 + 1);
        const action = chooseComputerAction(match, 'normal', { random, peeks });
        return action.type === 'flip' && action.pieceIndex;
      });
    expect(new Set(flipped(true))).toEqual(new Set([23]));
    expect(new Set(flipped(false)).size).toBeGreaterThan(1);
  });

  describe('teaming up', () => {
    // Black's rook can take the partner's rook or the target's soldier
    const choice = (extra: Partial<Match> = {}) =>
      position(
        GAME_MODES.threeKingdoms,
        {
          20: piece('Rook', 'team-c'),
          24: piece('Rook', 'team-b'),
          0: piece('Pawn', 'team-a'),
          42: piece('Pawn', 'team-a'),
        },
        { currentPlayerIndex: 2, currentFactionIndex: 2, ...extra }
      );
    const taken = (match: Match, targetFactionId: string | null, random = () => 0) => {
      const action = chooseComputerAction(match, 'normal', { random, targetFactionId });
      return action.type === 'capture' ? match.board[action.toIndex]?.factionId : null;
    };

    it('should go for the target and spare the partner', () => {
      expect(taken(choice(), 'team-a')).toBe('team-a');
      expect(taken(choice(), null)).toBe('team-b');
    });

    it('should still play for itself now and then', () => {
      expect(taken(choice(), 'team-a', () => 0.9)).toBe('team-b');
    });

    it('should stop once only two sides are left', () => {
      const match = choice({ activeFactions: ['team-b', 'team-c'], currentFactionIndex: 1 });
      expect(taken(match, 'team-a')).toBe('team-b');
    });
  });

  it('should leave a cheap piece that is protected', () => {
    const match = position(GAME_MODES.classic, {
      0: piece('Guard', 'red'),
      1: piece('Pawn', 'black'),
      2: piece('King', 'black'),
      31: piece('Pawn', 'red'),
    });
    expect(chooseComputerAction(match, 'hard', calm)).not.toMatchObject({ toIndex: 1 });
  });

  it('should move a threatened piece out of reach', () => {
    const match = position(GAME_MODES.classic, {
      5: piece('Rook', 'red'),
      6: piece('Guard', 'black'),
      31: piece('Pawn', 'black'),
    });
    expect(chooseComputerAction(match, 'normal', calm)).toMatchObject({
      type: 'move',
      fromIndex: 5,
    });
  });

  it('should finish off the last enemy piece', () => {
    const match = position(
      GAME_MODES.threeKingdoms,
      { 0: piece('Horse', 'team-a'), 7: piece('Pawn', 'team-b'), 9: piece('Pawn', 'team-a') },
      { activeFactions: ['team-a', 'team-b'] }
    );
    expect(chooseComputerAction(match, 'hard', calm)).toMatchObject({
      type: 'capture',
      toIndex: 7,
    });
  });

  it('should not walk back into a position it has just left', () => {
    const rook = piece('Rook', 'red');
    const king = piece('King', 'black');
    const match = position(GAME_MODES.classic, { 0: rook, 30: king });
    const first = chooseComputerAction(match, 'normal', calm);
    expect(first.type).toBe('move');
    const after = executeAction(match, first);
    const second = chooseComputerAction(match, 'normal', { ...calm, recentBoards: [after.board] });
    expect(second).not.toEqual(first);
  });

  it('should answer right away once time is up', () => {
    const match = position(GAME_MODES.classic, {
      0: piece('Rook', 'red'),
      1: piece('Pawn', 'black'),
      31: piece('King', 'black'),
    });
    const action = chooseComputerAction(match, 'hard', { ...calm, isPastDeadline: () => true });
    expect(action).toMatchObject({ type: 'capture', toIndex: 1 });
  });
});

it('should beat the easy level with the normal level', () => {
  let wins = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const random = (Math.random = createRandom(seed));
    let match = createInitialMatch(GAME_MODES.classic);
    const boards: Board[] = [];
    for (let turn = 0; turn < 400 && match.status !== 'ended'; turn++) {
      const level = match.currentPlayerIndex === seed % 2 ? 'normal' : 'easy';
      const recentBoards = boards.slice(-12);
      const action = chooseComputerAction(match, level, { random, recentBoards });
      boards.push(match.board);
      match = executeAction(match, action);
    }
    if (match.winner === match.playerFactionMap[seed % 2]) wins++;
  }
  expect(wins).toBeGreaterThanOrEqual(5);
}, 20000);

it('should win most Three Kingdoms games at level hard against two at normal, even on a slow phone', () => {
  let wins = 0;
  const games = 9;
  for (let seed = 1; seed <= games; seed++) {
    const random = (Math.random = createRandom(seed * 101));
    const isPastDeadline = () => true; // No time to look deeper than the captures
    const boards: Board[] = [];
    let match = createInitialMatch(GAME_MODES.threeKingdoms);
    while (match.status !== 'ended') {
      const level = match.currentPlayerIndex === seed % 3 ? 'hard' : 'normal';
      const recentBoards = boards.slice(-12);
      boards.push(match.board);
      match = executeAction(
        match,
        chooseComputerAction(match, level, { random, recentBoards, isPastDeadline })
      );
    }
    if (match.winner === match.playerFactionMap[seed % 3]) wins++;
  }
  expect(wins).toBeGreaterThan(games / 2);
}, 40000);
