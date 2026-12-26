/**
 * Shared colours for the wooden, minimalist look
 */

import { FactionColor } from '../core/types';

export const COLORS = {
  background: '#F3E7D3',
  surface: '#FFFAF1',
  line: '#D9C6A5',
  text: '#3B2A1A',
  textMuted: '#7B664D',
  accent: '#8A4B1F',
  /** Behind something without an edge of its own while it is pressed */
  pressed: 'rgba(138, 75, 31, 0.12)',
  accentText: '#FFF6E6',
  warning: '#B4530A',

  boardFrame: '#7A4A21',
  board: '#E6BE85',
  boardLine: '#8C5A2B',

  pieceFace: '#F5DFB6',
  pieceBack: '#A5692F',

  select: '#F2A900',
  /** The same yellow: a side has green pieces, and green dots looked like small ones */
  move: '#F2A900',
  capture: '#D23B2E',
  suggest: '#1F6FB5',
  /** Marks that only show something, on pieces that cannot be played */
  inspect: '#3B2A1A',
};

/** Largest system text size followed next to the board, where space is fixed */
export const MAX_FONT_SCALE = 1.25;
/** Text that has to stay on one line: with an unusually wide font it shrinks, never cut off */
export const ONE_LINE = {
  numberOfLines: 1,
  adjustsFontSizeToFit: true,
  minimumFontScale: 0.7,
} as const;
/** Largest system text size followed in the menu and dialogs, which scroll */
export const MAX_READING_SCALE = 1.5;
/** Below this height, decoration gives way to what people came for */
export const SHORT_SCREEN = 640;
/** From this width on, a computer's window: the menu spreads out over it */
export const WIDE_SCREEN = 900;
/** Widest the layout grows on tablets */
export const MAX_CONTENT_WIDTH = 620;

/**
 * Pieces that are painted all over and have no word on them. The sides are as far apart in
 * brightness as in colour, so they stay apart for most people who see colours differently.
 */
export const PIECE_PAINT: Record<FactionColor, { face: string; rim: string }> = {
  green: { face: '#63B97C', rim: '#2F6B44' },
  red: { face: '#C2352A', rim: '#7E1A13' },
  black: { face: '#2E2A27', rim: '#0F0D0C' },
};

/** Ink for each faction. Always shown together with the faction's name, never colour alone. */
export const FACTION_INK: Record<FactionColor, string> = {
  green: '#1F7A3A',
  red: '#C02A21',
  black: '#262321',
};
