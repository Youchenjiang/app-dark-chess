/**
 * What the players' sides look like. Shape and brightness differ too, not only the colour.
 */

import type { SideColor } from '../types';

/** Two players get the pair that is easiest to tell apart */
export const sidesOf = (playerCount: number): readonly SideColor[] =>
  playerCount === 2 ? ['red', 'black'] : ['red', 'green', 'black'];

export const SIDE_NAMES: Record<SideColor, string> = { red: '紅', green: '綠', black: '黑' };
