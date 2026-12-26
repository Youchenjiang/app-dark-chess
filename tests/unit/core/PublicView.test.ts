/**
 * What may be known about a match: nothing about face-down pieces, and enough to play on
 */

import { chooseComputerAction } from '../../../src/core/ComputerPlayer';
import { createArrangedMatch, createInitialMatch } from '../../../src/core/BoardGenerator';
import { executeAction } from '../../../src/core/GameEngine';
import { GAME_MODES } from '../../../src/core/GameModes';
import {
  UNKNOWN_SIDE,
  countPiecesLeft,
  readAction,
  toPublicPositions,
  validateAction,
  withPlainIds,
} from '../../../src/core/PublicView';
import { Action, GameMode, Match } from '../../../src/core/types';

const start = (mode: GameMode) =>
  withPlainIds(createArrangedMatch(mode, { firstPlayer: 0, ownColor: null }));

function playGame(mode: GameMode, limit = 400): Match[] {
  const positions = [start(mode)];
  while (positions.length <= limit && positions[positions.length - 1].status !== 'ended') {
    const match = positions[positions.length - 1];
    positions.push(executeAction(match, chooseComputerAction(match, 'easy')!));
  }
  return positions;
}

const cells = (match: Match) => match.board.map((_, index) => index);
const listLegal = (match: Match): Action[] =>
  cells(match)
    .flatMap((fromIndex): Action[] => [
      { type: 'flip', pieceIndex: fromIndex },
      ...cells(match).flatMap((toIndex): Action[] => [
        { type: 'move', fromIndex, toIndex },
        { type: 'capture', fromIndex, toIndex },
      ]),
    ])
    .filter(action => validateAction(match, action).isValid);

describe.each(Object.values(GAME_MODES))('What everyone may see in $id', mode => {
  const positions = playGame(mode, 60);

  it('should be the same whatever the face-down pieces are', () => {
    positions.forEach((match, turn) => {
      const down = match.board.flatMap((piece, i) => (piece && !piece.isRevealed ? [i] : []));
      const swapped = { ...match, board: [...match.board] };
      down.forEach((place, i) => {
        // The next piece moves here, under the id that belongs to the place
        const other = match.board[down[(i + 1) % down.length]]!;
        swapped.board[place] = { ...other, id: match.board[place]!.id };
      });
      const [shown] = toPublicPositions([match]);
      expect(JSON.stringify(toPublicPositions([swapped])[0])).toBe(JSON.stringify(shown));
      expect(shown.board.filter(piece => piece?.factionId === UNKNOWN_SIDE)).toHaveLength(
        down.length
      );
      expect(shown.turnCount ?? 0).toBe(turn);
    });
  });

  it('should be enough to know what can be played and how many pieces are left', () => {
    positions
      .filter((_, turn) => turn % 10 === 0)
      .forEach(match => {
        const [shown] = toPublicPositions([match]);
        expect(listLegal(shown)).toEqual(listLegal(match));
        match.factions.forEach(({ id }) =>
          expect(countPiecesLeft(shown, id)).toBe(
            match.board.filter(piece => piece?.factionId === id).length
          )
        );
      });
  });

  it('should show in earlier positions only what has been turned over since', () => {
    const shown = toPublicPositions(positions);
    const last = shown[shown.length - 1];
    const unknown = last.board.flatMap(piece => (piece && !piece.isRevealed ? [piece.id] : []));
    shown.forEach(({ board }, i) =>
      board.forEach((piece, index) => {
        if (piece && unknown.includes(piece.id)) expect(piece.factionId).toBe(UNKNOWN_SIDE);
        else expect(piece).toEqual(positions[i].board[index]);
      })
    );
  });
});

describe('Piece ids', () => {
  it('should say nothing about the pieces', () => {
    const match = withPlainIds(createInitialMatch(GAME_MODES.classic));
    expect(match.board.map(piece => piece!.id)).toEqual(cells(match).map(i => `piece-${i}`));
    const empty = { ...match, board: [null, ...match.board.slice(1)] };
    expect(withPlainIds(empty).board[0]).toBeNull();
  });
});

describe('Counting pieces', () => {
  it('should look at the board once everything is face up', () => {
    const match = start(GAME_MODES.classic);
    expect(countPiecesLeft(match, 'red')).toBe(16);
  });
});

describe('Actions from another phone', () => {
  it('should come out as they went in', () => {
    const actions: Action[] = [
      { type: 'flip', pieceIndex: 3 },
      { type: 'move', fromIndex: 1, toIndex: 2 },
      { type: 'capture', fromIndex: 4, toIndex: 8 },
    ];
    actions.forEach(action => {
      expect(readAction(JSON.parse(JSON.stringify(action)))).toEqual(action);
      expect(readAction({ ...action, extra: 'x' })).toEqual(action);
    });
  });

  it('should be nothing when they are not actions', () => {
    [
      null,
      undefined,
      'flip',
      7,
      {},
      { type: 'pass' },
      { type: 'flip' },
      { type: 'flip', pieceIndex: '3' },
      { type: 'flip', pieceIndex: 1.5 },
      { type: 'move', fromIndex: 1 },
      { type: 'capture', toIndex: 1 },
    ].forEach(data => expect(readAction(data)).toBeNull());
  });
});
