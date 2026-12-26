/**
 * Who sits where: the person holding the phone, and whoever they play with
 */

import type { ComputerLevel } from '../core/ComputerPlayer';

/** Everyone who can take part. A computer is written as its level. */
export type Player =
  | 'you'
  /** Plays on this phone too */
  | 'friend'
  /** Plays on another phone */
  | 'guest'
  | ComputerLevel;
export type Seat = Player | 'empty';

/** Everybody in the order they play, starting with the person holding the phone */
export const playersAt = (others: Seat[]): Player[] => [
  'you',
  ...others.filter((seat): seat is Player => seat !== 'empty'),
];

export const LEVELS: ComputerLevel[] = ['easy', 'normal', 'hard'];

export const isComputer = (seat: Seat): seat is ComputerLevel => (LEVELS as Seat[]).includes(seat);
export const computersIn = (seats: Seat[]): ComputerLevel[] => seats.filter(isComputer);

/** Whether somebody holding this phone plays for that seat */
export const playsHere = (seat: Seat): boolean => seat === 'you' || seat === 'friend';

/** The player this phone belongs to, or null when people share it */
export const ownPlayer = (seats: Seat[]): number | null =>
  seats.includes('friend') ? null : seats.indexOf('you');

/** One person facing only computers: the only games with a winning and a losing side for them */
export const isSolo = (seats: Seat[]): boolean =>
  computersIn(seats).length > 0 &&
  seats.every(seat => seat === 'you' || seat === 'empty' || isComputer(seat));

/**
 * Games between phones are for two so far: a guest and anyone else cannot both stay, so the seat
 * chosen last wins and the other one is left empty
 */
export const fitOthers = (others: Seat[], chosen: number): Seat[] =>
  others.includes('guest') && !others.includes('empty')
    ? others.map((seat, i) => (i === chosen ? seat : 'empty'))
    : others;

/** Two computers can go for the same person */
export const canTeamUp = (seats: Seat[]): boolean => computersIn(seats).length === 2;

const SEATS: unknown[] = ['you', 'friend', 'guest', 'empty', ...LEVELS];

/** Players of a stored game, or null. Older games say who is a person, and one level for all. */
export function readPlayers(seats: unknown, level: unknown): Player[] | null {
  if (!Array.isArray(seats) || seats.length === 0) return null;
  const computer = LEVELS.find(known => known === level) ?? 'normal';
  const players = seats.map((seat, player) =>
    seat === 'computer' ? computer : seat === 'human' ? (player === 0 ? 'you' : 'friend') : seat
  );
  return players.every(player => player !== 'empty' && SEATS.includes(player)) ? players : null;
}

interface SavedChoices {
  others?: unknown;
  /** Before every seat had its own choice */
  modeId?: unknown;
  opponent?: unknown;
  level?: unknown;
}

/** The two seats beside the person, from the stored settings of this version or an older one */
export function readOthers({ others, modeId, opponent, level }: SavedChoices): Seat[] {
  if (Array.isArray(others)) {
    const isUsable =
      others.length === 2 &&
      others.every(seat => seat !== 'you' && SEATS.includes(seat)) &&
      others.some(seat => seat !== 'empty');
    return isUsable ? others : ['normal', 'normal'];
  }
  const other = opponent === 'people' ? 'friend' : LEVELS.find(known => known === level);
  return [other ?? 'normal', modeId === 'classic' ? 'empty' : (other ?? 'normal')];
}
