/**
 * Whose pieces have which colour
 */

import type { SideColor } from '../types';

/** Two players get the pair that is easiest to tell apart */
export const sidesOf = (playerCount: number): readonly SideColor[] =>
  playerCount === 2 ? ['red', 'black'] : ['red', 'green', 'black'];
