/**
 * The games on the home screen, in the order they are listed
 */

import type { ComponentType } from 'react';
import { BOARD_GAMES } from '../games';
import { DarkChessEmblem } from '../components/DarkChessEmblem';

export interface HomeGame {
  id: string;
  name: string;
  Emblem: ComponentType<{ size: number }>;
}

/** Dark chess is not one of the games that plug in */
export const DARK_CHESS = 'dark-chess';

export const GAMES: HomeGame[] = [
  { id: DARK_CHESS, name: '暗棋', Emblem: DarkChessEmblem },
  ...BOARD_GAMES,
];
