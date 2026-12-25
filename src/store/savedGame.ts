/**
 * Text form of an unfinished game, for storage between launches
 */

import { GAME_MODES } from '../core/GameModes';
import { Match } from '../core/types';
import type { ComputerLevel } from '../core/ComputerPlayer';
import type { Seat } from './gameStore';

/** Raise this when Match changes shape; older saves are then ignored */
const VERSION = 1;

export interface SavedGame {
  match: Match;
  seats: Seat[];
  matchLevel: ComputerLevel;
}

export function serializeGame({ match, seats, matchLevel }: SavedGame): string {
  // The mode holds rule code, so only its id is stored
  const { mode, ...rest } = match;
  return JSON.stringify({ version: VERSION, modeId: mode.id, match: rest, seats, matchLevel });
}

/** Returns null for anything that is not a complete save of this version */
export function deserializeGame(text: string): SavedGame | null {
  const saved = JSON.parse(text);
  const mode = Object.values(GAME_MODES).find(m => m.id === saved?.modeId);
  if (!mode || saved.version !== VERSION || saved.match?.board?.length !== mode.boardSize) {
    return null;
  }
  return {
    match: { ...saved.match, mode },
    seats: saved.seats,
    matchLevel: saved.matchLevel,
  };
}
