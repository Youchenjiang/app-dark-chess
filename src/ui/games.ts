/**
 * The games on the home screen, in the order they are listed
 */

import type { ComponentType } from 'react';
import { DarkChessEmblem } from '../components/DarkChessEmblem';

export interface HomeGame {
  id: string;
  name: string;
  Emblem: ComponentType<{ size: number }>;
}

export const GAMES: HomeGame[] = [{ id: 'dark-chess', name: '暗棋', Emblem: DarkChessEmblem }];
