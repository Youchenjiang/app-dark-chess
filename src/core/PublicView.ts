/**
 * What every player may know about a match, for phones that play over a network
 * Pure TypeScript - NO React dependencies
 */

import { validateCapture, validateFlip, validateMove } from './GameEngine';
import { Action, Match, Piece, ValidationResult } from './types';

/** Stands in for the side of a piece nobody has seen yet. No faction has this id. */
export const UNKNOWN_SIDE = '';

/**
 * The same match with piece ids that give nothing away: ids normally spell out the side and the
 * type. They follow the starting places, which everyone can see, and never change afterwards.
 */
export function withPlainIds(match: Match): Match {
  return {
    ...match,
    board: match.board.map((piece, index) => piece && { ...piece, id: `piece-${index}` }),
  };
}

/** Everything known about a face-down piece: where it is */
const unknownPiece = ({ id }: Piece): Piece => ({
  id,
  type: 'Pawn', // Has to be something; the side says that it means nothing
  factionId: UNKNOWN_SIDE,
  isRevealed: false,
  isDead: false,
});

/**
 * Positions of a match as they may be sent to anyone. Pieces that are still face down in the
 * last one are blanked in all of them. Needs ids from `withPlainIds`.
 */
export function toPublicPositions(positions: Match[]): Match[] {
  const last = positions[positions.length - 1];
  const hidden = new Set(last.board.flatMap(piece => (piece && !piece.isRevealed ? piece.id : [])));
  return positions.map(position => ({
    ...position,
    board: position.board.map(piece =>
      piece && hidden.has(piece.id) ? unknownPiece(piece) : piece
    ),
  }));
}

/** Pieces a faction still has on the board, face-down ones included, also where those are blank */
export function countPiecesLeft(match: Match, factionId: string): number {
  if (!match.board.some(piece => piece?.factionId === UNKNOWN_SIDE)) {
    return match.board.filter(piece => piece?.factionId === factionId).length;
  }
  const lost = Object.values(match.capturedByFaction)
    .flat()
    .filter(piece => piece.factionId === factionId);
  return match.factions.find(f => f.id === factionId)!.pieceCount - lost.length;
}

/** Whether an action is legal; works on public positions too */
export function validateAction(match: Match, action: Action): ValidationResult {
  switch (action.type) {
    case 'flip':
      return validateFlip(match, action.pieceIndex);
    case 'move':
      return validateMove(match, action.fromIndex, action.toIndex);
    case 'capture':
      return validateCapture(match, action.fromIndex, action.toIndex);
  }
}

/** The action in something another phone sent, or null when there is none in it */
export function readAction(data: unknown): Action | null {
  const { type, pieceIndex, fromIndex, toIndex } = (data ?? {}) as Record<string, unknown>;
  const isIndex = (value: unknown): value is number => Number.isInteger(value);
  if (type === 'flip') return isIndex(pieceIndex) ? { type, pieceIndex } : null;
  if (type !== 'move' && type !== 'capture') return null;
  return isIndex(fromIndex) && isIndex(toIndex) ? { type, fromIndex, toIndex } : null;
}
