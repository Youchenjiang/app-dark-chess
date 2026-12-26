/** Colours in the order of play; two players take the first two, the easiest pair to tell apart */
import type { SideColor } from '../types';

export const SIDE_COLORS: SideColor[] = ['black', 'green', 'red'];

export const SIDE_NAMES: Record<SideColor, string> = { black: '黑', green: '綠', red: '紅' };
