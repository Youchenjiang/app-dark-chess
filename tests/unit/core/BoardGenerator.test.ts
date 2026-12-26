/**
 * Unit tests for BoardGenerator.ts (T015)
 */

import { createArrangedMatch, createInitialMatch } from '../../../src/core/BoardGenerator';
import { GAME_MODES } from '../../../src/core/GameModes';
import { TOTAL_PIECES_PER_COLOR, PIECE_COUNTS } from '../../../src/core/rules';
import { PieceType } from '../../../src/core/types';
import { BOARD_SIZE } from '../../../src/core/boardUtils';

describe('BoardGenerator', () => {
  describe('createInitialMatch', () => {
    it('should create a match with 32 pieces', () => {
      const match = createInitialMatch();
      expect(match.board.length).toBe(BOARD_SIZE);
      expect(match.board.filter(p => p !== null).length).toBe(BOARD_SIZE);
    });

    it('should have all pieces face-down initially', () => {
      const match = createInitialMatch();
      match.board.forEach(piece => {
        if (piece !== null) {
          expect(piece.isRevealed).toBe(false);
          expect(piece.isDead).toBe(false);
        }
      });
    });

    it('should have exactly 16 red and 16 black pieces', () => {
      const match = createInitialMatch();
      const redCount = match.board.filter(p => p?.factionId === 'red').length;
      const blackCount = match.board.filter(p => p?.factionId === 'black').length;
      expect(redCount).toBe(TOTAL_PIECES_PER_COLOR);
      expect(blackCount).toBe(TOTAL_PIECES_PER_COLOR);
    });

    it('should have correct piece type distribution for each faction', () => {
      const match = createInitialMatch();
      const redPieces = match.board.filter(p => p?.factionId === 'red');
      const blackPieces = match.board.filter(p => p?.factionId === 'black');

      // Check red pieces
      for (const [type, count] of Object.entries(PIECE_COUNTS) as [PieceType, number][]) {
        const redTypeCount = redPieces.filter(p => p?.type === type).length;
        expect(redTypeCount).toBe(count);
      }

      // Check black pieces
      for (const [type, count] of Object.entries(PIECE_COUNTS) as [PieceType, number][]) {
        const blackTypeCount = blackPieces.filter(p => p?.type === type).length;
        expect(blackTypeCount).toBe(count);
      }
    });

    it('should initialize match status as waiting-first-flip', () => {
      const match = createInitialMatch();
      expect(match.status).toBe('waiting-first-flip');
      expect(match.currentFactionIndex).toBe(0);
      expect(match.winner).toBe(null);
    });

    it('should have empty captured maps', () => {
      const match = createInitialMatch();
      expect(match.capturedByFaction['red']).toEqual([]);
      expect(match.capturedByFaction['black']).toEqual([]);
    });

    it('should have unique piece IDs', () => {
      const match = createInitialMatch();
      const ids = match.board.map(p => p?.id).filter(id => id !== undefined) as string[];
      const uniqueIds = new Set(ids);
      expect(uniqueIds.size).toBe(ids.length);
    });

    it('should shuffle pieces randomly (different positions in multiple runs)', () => {
      const match1 = createInitialMatch();
      const match2 = createInitialMatch();

      expect(match1.board).not.toBe(match2.board); // Different instances
    });
  });

  describe('createInitialMatch - Three Kingdoms Mode', () => {

    it('should create a Three Kingdoms match with 45 positions', () => {
      const match = createInitialMatch(GAME_MODES.threeKingdoms);
      expect(match.board.length).toBe(45);
    });

    it('should fill four corner blocks and leave the centre cross empty', () => {
      const { board } = createInitialMatch(GAME_MODES.threeKingdoms);
      board.forEach((piece, index) => {
        const isCross = Math.floor(index / 5) === 4 || index % 5 === 2;
        expect(piece === null).toBe(isCross);
      });
    });

    it('should have exactly 32 pieces (12 Team A + 10 Team B + 10 Team C)', () => {
      const match = createInitialMatch(GAME_MODES.threeKingdoms);
      const pieces = match.board.filter(p => p !== null);
      expect(pieces.length).toBe(32);

      const teamA = pieces.filter(p => p?.factionId === 'team-a');
      const teamB = pieces.filter(p => p?.factionId === 'team-b');
      const teamC = pieces.filter(p => p?.factionId === 'team-c');

      expect(teamA.length).toBe(12);
      expect(teamB.length).toBe(10);
      expect(teamC.length).toBe(10);
    });

    it('should have Team A (Green) with ONLY 2 Generals + 10 Soldiers', () => {
      const match = createInitialMatch(GAME_MODES.threeKingdoms);
      const teamAPieces = match.board.filter(p => p?.factionId === 'team-a');

      // Count piece types
      const generals = teamAPieces.filter(p => p?.type === 'King').length;
      const soldiers = teamAPieces.filter(p => p?.type === 'Pawn').length;
      const advisors = teamAPieces.filter(p => p?.type === 'Guard').length;
      const ministers = teamAPieces.filter(p => p?.type === 'Minister').length;
      const rooks = teamAPieces.filter(p => p?.type === 'Rook').length;
      const horses = teamAPieces.filter(p => p?.type === 'Horse').length;
      const cannons = teamAPieces.filter(p => p?.type === 'Cannon').length;

      expect(generals).toBe(2);
      expect(soldiers).toBe(10);
      expect(advisors).toBe(0);
      expect(ministers).toBe(0);
      expect(rooks).toBe(0);
      expect(horses).toBe(0);
      expect(cannons).toBe(0);
    });

    it('should have Team B (Red) with ONLY 2 of each support piece type (no Generals, no Soldiers)', () => {
      const match = createInitialMatch(GAME_MODES.threeKingdoms);
      const teamBPieces = match.board.filter(p => p?.factionId === 'team-b');

      // Count piece types
      const generals = teamBPieces.filter(p => p?.type === 'King').length;
      const soldiers = teamBPieces.filter(p => p?.type === 'Pawn').length;
      const advisors = teamBPieces.filter(p => p?.type === 'Guard').length;
      const ministers = teamBPieces.filter(p => p?.type === 'Minister').length;
      const rooks = teamBPieces.filter(p => p?.type === 'Rook').length;
      const horses = teamBPieces.filter(p => p?.type === 'Horse').length;
      const cannons = teamBPieces.filter(p => p?.type === 'Cannon').length;

      expect(generals).toBe(0);
      expect(soldiers).toBe(0);
      expect(advisors).toBe(2);
      expect(ministers).toBe(2);
      expect(rooks).toBe(2);
      expect(horses).toBe(2);
      expect(cannons).toBe(2);
    });

    it('should have Team C (Black) with same distribution as Team B', () => {
      const match = createInitialMatch(GAME_MODES.threeKingdoms);
      const teamCPieces = match.board.filter(p => p?.factionId === 'team-c');

      // Count piece types
      const generals = teamCPieces.filter(p => p?.type === 'King').length;
      const soldiers = teamCPieces.filter(p => p?.type === 'Pawn').length;
      const advisors = teamCPieces.filter(p => p?.type === 'Guard').length;
      const ministers = teamCPieces.filter(p => p?.type === 'Minister').length;
      const rooks = teamCPieces.filter(p => p?.type === 'Rook').length;
      const horses = teamCPieces.filter(p => p?.type === 'Horse').length;
      const cannons = teamCPieces.filter(p => p?.type === 'Cannon').length;

      expect(generals).toBe(0);
      expect(soldiers).toBe(0);
      expect(advisors).toBe(2);
      expect(ministers).toBe(2);
      expect(rooks).toBe(2);
      expect(horses).toBe(2);
      expect(cannons).toBe(2);
    });

    it('should have 13 empty positions (45 - 32)', () => {
      const match = createInitialMatch(GAME_MODES.threeKingdoms);
      const emptyPositions = match.board.filter(p => p === null);
      expect(emptyPositions.length).toBe(13);
    });
  });
});

describe('createArrangedMatch', () => {
  it('should let the first flip decide when no side was picked', () => {
    const match = createArrangedMatch(GAME_MODES.threeKingdoms, { firstPlayer: 2, ownColor: null });
    expect(match).toMatchObject({ status: 'waiting-first-flip', currentPlayerIndex: 2 });
    expect(Object.values(match.playerFactionMap)).toEqual([null, null, null]);
  });

  it.each([0, 1, 2])('should give player 0 the picked side when player %i starts', firstPlayer => {
    const match = createArrangedMatch(GAME_MODES.threeKingdoms, { firstPlayer, ownColor: 'red' });
    const sides = Object.values(match.playerFactionMap);
    expect(match.status).toBe('in-progress');
    expect(sides[0]).toBe('team-b');
    expect([...sides].sort()).toEqual(['team-a', 'team-b', 'team-c']);
    expect(match.activeFactions[match.currentFactionIndex]).toBe(sides[firstPlayer]);
    expect(match.board.every(p => p === null || !p.isRevealed)).toBe(true);
  });

  it('should ignore a side the mode does not have', () => {
    const match = createArrangedMatch(GAME_MODES.classic, { firstPlayer: 1, ownColor: 'green' });
    expect(match).toMatchObject({ status: 'waiting-first-flip', currentPlayerIndex: 1 });
  });
});
