/**
 * Text form of an unfinished game, for storage between launches
 *
 * Only the starting position and the actions are stored. Playing them again through the
 * engine brings back every earlier position, so undo and review work after a relaunch.
 */

import { DRAW_COUNTER_START, executeAction } from '../core/GameEngine';
import { GAME_MODES } from '../core/GameModes';
import { Action, Match } from '../core/types';
import type { Cheat } from './gameStore';
import { Player, readPlayers } from './seats';

/** Raise this when the format or the rules change; older saves are then ignored */
const VERSION = 2;

export interface SavedGame {
  match: Match;
  history: Match[];
  seats: Player[];
  matchTeamsUp: boolean;
  matchCheat: Cheat | null;
}

/** The action that led to a position */
function actionBefore({ lastAction }: Match): Action {
  const { type, fromIndex, toIndex } = lastAction!;
  return type === 'flip' ? { type, pieceIndex: toIndex } : { type, fromIndex, toIndex };
}

export function serializeGame({ match, history, ...settings }: SavedGame): string {
  const positions = [...history, match];
  // The mode holds rule code, so only its id is stored
  const { mode, ...start } = positions[0];
  const actions = positions.slice(1).map(actionBefore);
  return JSON.stringify({ version: VERSION, modeId: mode.id, start, actions, ...settings });
}

/**
 * Returns null for a save of another version. Throws when the content does not add up,
 * for example when an action is not legal.
 */
export function deserializeGame(text: string): SavedGame | null {
  const saved = JSON.parse(text);
  const mode = Object.values(GAME_MODES).find(m => m.id === saved?.modeId);
  if (!mode || saved.version !== VERSION) return null;
  const seats = readPlayers(saved.seats, saved.matchLevel);
  if (seats?.length !== mode.playerCount) return null;

  const history: Match[] = [];
  let match: Match = { ...saved.start, mode };
  for (const action of saved.actions as Action[]) {
    history.push(match);
    match = executeAction(match, action);
  }
  // Begun before classic games had a limit: the count starts now, also after an undo
  const withCount = (position: Match): Match =>
    position.movesWithoutCapture === null
      ? { ...position, movesWithoutCapture: DRAW_COUNTER_START }
      : position;
  return {
    match: withCount(match),
    history: history.map(withCount),
    seats,
    matchTeamsUp: saved.matchTeamsUp === true, // Missing from games saved before the option
    matchCheat: saved.matchCheat ?? null,
  };
}
