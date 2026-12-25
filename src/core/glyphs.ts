/**
 * Characters printed on the pieces
 * Pure TypeScript - NO React dependencies
 */

import { Piece, PieceColor, PieceType } from './types';

const RED_GLYPHS: Record<PieceType, string> = {
  King: '帥',
  Guard: '仕',
  Minister: '相',
  Rook: '俥',
  Horse: '傌',
  Cannon: '炮',
  Pawn: '兵',
};

const BLACK_GLYPHS: Record<PieceType, string> = {
  King: '將',
  Guard: '士',
  Minister: '象',
  Rook: '車',
  Horse: '馬',
  Cannon: '包',
  Pawn: '卒',
};

/** Character for a piece type in the red or black character set */
export function getGlyph(type: PieceType, ink: PieceColor): string {
  return ink === 'red' ? RED_GLYPHS[type] : BLACK_GLYPHS[type];
}

/** Character to draw for a piece (falls back on its faction when none is stored) */
export function getPieceGlyph(piece: Piece): string {
  const isRed = piece.factionId === 'red' || piece.factionId === 'team-b';
  return piece.glyph ?? getGlyph(piece.type, isRed ? 'red' : 'black');
}
