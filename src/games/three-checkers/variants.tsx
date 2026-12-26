/**
 * The boards to choose from, the usual one first
 */

import React from 'react';
import type { GameVariant } from '../types';
import { SizePicture } from './SizePicture';
import { SIZES, Size, getStar } from './star';

const NAMES: Record<Size, string> = { small: '小', six: '小', standard: '標準', large: '大' };

export const variants: GameVariant[] = SIZES.map(board => ({
  id: board,
  name: NAMES[board],
  note: `${getStar(board).piecesPerPlayer} 顆`,
  Picture: ({ size }) => <SizePicture board={board} size={size} />,
}));
