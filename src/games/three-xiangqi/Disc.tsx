/**
 * Disc - One round wooden piece with its word
 */

import React from 'react';
import { PieceDisc } from '../../components/PieceDisc';
import { ownerOf } from './engine';
import { SIDE_COLORS, glyphOf } from './words';

export const Disc: React.FC<{ cell: number; size: number }> = React.memo(({ cell, size }) => (
  <PieceDisc
    piece={{
      id: String(cell),
      type: 'King',
      factionId: '',
      isRevealed: true,
      isDead: false,
      glyph: glyphOf(cell),
    }}
    color={SIDE_COLORS[ownerOf(cell)]}
    size={size}
  />
));
Disc.displayName = 'Disc';
