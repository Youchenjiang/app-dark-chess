/**
 * What the players' sides look like, on the board and in pictures
 */

import type { SideColor } from '../types';
import type { PlayerCount } from './star';

/** Two players get the pair that is easiest to tell apart */
export const SIDE_COLORS: Record<PlayerCount, readonly SideColor[]> = {
  2: ['red', 'black'],
  3: ['red', 'green', 'black'],
};
export const SIDE_NAMES: Record<SideColor, string> = { red: '紅', green: '綠', black: '黑' };
