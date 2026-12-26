/**
 * Ready-made setups, so nobody has to place 25 pieces by hand. Every game offers them with small
 * changes, so that knowing the patterns does not tell where a rival's flag stands.
 */

import { ARMY_SIZE, SLOT_SPOTS, COLS } from './map';
import { FLAG, MINE, canStartAt } from './pieces';

/** Each written as its owner sees it, front row on top; dots are camps */
const PATTERNS = [
  // Even: strong pieces on both edges
  '48685 3.9.4 29.71 B.5.B 7M639 MFM87',
  // One side: the best pieces along one railway, bombs behind them
  '35748 1.8.6 49.75 2.B.9 3B6M9 87MFM',
  // Middle: strength around the camps
  '86457 7.3.8 52.14 6.B.9 9B3M7 M8MF9',
  // Guard: the commander and a bomb near the flag
  '57486 4.7.3 69.28 5.9.8 1M3B7 MFMB9',
  // Empty city: the flag looks open, the mines stand on the other side
  '46835 3.7.2 81.96 5.9.B 4B78M 9F7MM',
].map(rows => rows.replace(/[ .]/g, ''));

/** The slot on the other side of the middle column */
const MIRROR = SLOT_SPOTS.map(spot => {
  const col = spot % COLS;
  return SLOT_SPOTS.indexOf(spot - col + (COLS - 1 - col));
});

export function mirror(layout: string): string {
  return MIRROR.map(slot => layout[slot]).join('');
}

/** Exchange what stands in two places, or null where the rules do not allow it */
export function swap(layout: string, a: number, b: number): string | null {
  if (!canStartAt(layout[a], b) || !canStartAt(layout[b], a)) return null;
  const pieces = [...layout];
  [pieces[a], pieces[b]] = [pieces[b], pieces[a]];
  return pieces.join('');
}

const SWAPS = 7;

/** One pattern, turned over half of the time and with a few pieces exchanged */
function vary(pattern: string, random: () => number): string {
  let layout = pattern;
  if (random() < 0.5) layout = mirror(layout);
  const pick = () => Math.floor(random() * ARMY_SIZE);
  for (let i = 0; i < SWAPS; i++) {
    const [a, b] = [pick(), pick()];
    // The guard around the flag is what makes a pattern work
    if ([layout[a], layout[b]].some(kind => kind === FLAG || kind === MINE)) continue;
    layout = swap(layout, a, b) ?? layout;
  }
  return layout;
}

/** One of each pattern, in random order */
export function layoutOffers(random: () => number): string[] {
  const offers = PATTERNS.map(pattern => vary(pattern, random));
  for (let i = offers.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [offers[i], offers[j]] = [offers[j], offers[i]];
  }
  return offers;
}
