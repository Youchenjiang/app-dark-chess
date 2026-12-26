/**
 * Who sits where, and what a person may pick for themselves
 */

import { FactionColor } from '../core/types';

/** human: a person on this phone. friend: a person on another phone. */
export type Seat = 'human' | 'computer' | 'friend';

/** The player this phone belongs to, or null when it is passed around */
export function ownPlayer(seats: Seat[]): number | null {
  return seats.some(seat => seat !== 'human') ? seats.indexOf('human') : null;
}

/** What a person picks for themselves in cheat mode */
export interface Cheat {
  /** Their side, or null to let the first flip decide as usual */
  color: FactionColor | null;
  /** 0 to act first, 1 second, 2 third */
  order: number;
  /** The person sees what the face-down pieces are */
  peeks: boolean;
  /** The computers choose their actions knowing it */
  computerPeeks: boolean;
}
