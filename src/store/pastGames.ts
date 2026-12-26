/**
 * Decided games kept for looking back, newest first
 *
 * A game is stored as its first position and what each action changed. Unlike the unfinished
 * game, which goes through the engine again, this never asks the rules anything, so an old game
 * keeps its course and its ending when the rules change later.
 */

import { GAME_MODES } from '../core/GameModes';
import { UNKNOWN_SIDE } from '../core/PublicView';
import { FactionColor, GameMode, LastAction, Match, Piece } from '../core/types';
import type { Cheat } from './gameStore';
import { Player, ownPlayer, readPlayers } from './seats';

export const PAST_GAMES_LIMIT = 20;

/** Raise this only when the format changes; games of other versions are then dropped */
const VERSION = 1;

/** One line in the list */
export interface PastGame {
  id: string;
  /** Milliseconds since 1970 */
  endedAt: number;
  modeId: string;
  seats: Player[];
  teamsUp: boolean;
  cheat: Cheat | null;
  /** Side of the person on this phone, unless several shared it */
  ownColor: FactionColor | null;
  /** For that person, or simply whether somebody won */
  outcome: 'win' | 'loss' | 'draw';
  winnerColor: FactionColor | null;
}

/** Everything the board and the cards above it show of a game */
export interface ReplayGame {
  match: Match;
  /** Earlier positions, oldest first */
  history: Match[];
  seats: Player[];
  matchCheat: Cheat | null;
}

const findMode = (id: unknown) => Object.values(GAME_MODES).find(mode => mode.id === id);

type Details = Pick<PastGame, 'id' | 'endedAt' | 'seats' | 'teamsUp' | 'cheat'>;

export function summarizeGame(match: Match, details: Details): PastGame {
  const colorOf = (id?: string | null) => match.factions.find(f => f.id === id)?.color ?? null;
  const own = ownPlayer(details.seats);
  const ownId = own === null ? null : match.playerFactionMap[own];
  const isOut = ownId !== null && !match.activeFactions.includes(ownId);
  const isDraw = !isOut && match.winner === null;
  return {
    ...details,
    modeId: match.mode.id,
    ownColor: colorOf(ownId),
    outcome: isDraw ? 'draw' : ownId === null || match.winner === ownId ? 'win' : 'loss',
    winnerColor: colorOf(match.winner),
  };
}

/** What changed besides the board and the captured pieces, which follow from the action */
interface Step {
  action: Pick<LastAction, 'type' | 'playerIndex' | 'fromIndex' | 'toIndex'>;
  out?: string[];
  changes: Partial<Match>;
}

const FOLLOWED: (keyof Match)[] = ['mode', 'board', 'capturedByFaction', 'lastAction', 'turnCount'];

export function gameToText({ match, history }: Pick<ReplayGame, 'match' | 'history'>): string {
  const positions = [...history, match];
  const { mode, ...start } = positions[0];
  const steps = positions.slice(1).map((position, i): Step => {
    const before = positions[i];
    const { type, playerIndex, fromIndex, toIndex, eliminatedFactionIds } = position.lastAction!;
    const changed = Object.entries(position).filter(
      ([key, value]) =>
        !FOLLOWED.includes(key as keyof Match) &&
        JSON.stringify(value) !== JSON.stringify(before[key as keyof Match])
    );
    return {
      action: { type, playerIndex, fromIndex, toIndex },
      out: eliminatedFactionIds.length > 0 ? eliminatedFactionIds : undefined,
      changes: Object.fromEntries(changed),
    };
  });
  return JSON.stringify({ version: VERSION, modeId: mode.id, start, steps });
}

/** Position after a step. Throws when the step does not fit the position. */
function follow(before: Match, { action, out = [], changes }: Step): Match {
  const { type, playerIndex, fromIndex, toIndex } = action;
  const board = [...before.board];
  const mover = board[fromIndex];
  const factionId = { ...before.playerFactionMap, ...changes.playerFactionMap }[playerIndex];
  if (!mover) throw new Error('Step without a piece');

  const piece: Piece = { ...mover, isRevealed: true };
  const target = type === 'capture' ? board[toIndex] : null;
  const captured = target && { ...target, isDead: true };
  if (type === 'capture' && !(captured && factionId)) throw new Error('Step without a target');
  board[fromIndex] = null;
  board[toIndex] = piece;

  return {
    ...before,
    ...changes,
    board,
    capturedByFaction: captured
      ? {
          ...before.capturedByFaction,
          [factionId!]: [...before.capturedByFaction[factionId!], captured],
        }
      : before.capturedByFaction,
    lastAction: {
      ...action,
      piece,
      ...(captured && { captured }),
      eliminatedFactionIds: out,
    },
    turnCount: (before.turnCount ?? 0) + 1,
  };
}

/**
 * Whether every piece has a place and a side, which is all it takes to draw a position. In games
 * over a network, pieces that were never turned over have no known side.
 */
function isWhole({ board, factions, capturedByFaction }: Match, mode: GameMode): boolean {
  const pieces = [...board, ...Object.values(capturedByFaction).flat()];
  return (
    board.length === mode.boardSize &&
    pieces.every(
      piece =>
        piece === null ||
        factions.some(f => f.id === piece.factionId) ||
        (piece.factionId === UNKNOWN_SIDE && !piece.isRevealed)
    )
  );
}

/** Null when the text is damaged, or from a version or mode this app does not know */
export function textToGame(text: string | null): Pick<ReplayGame, 'match' | 'history'> | null {
  try {
    const saved = JSON.parse(text ?? 'null');
    const mode = findMode(saved?.modeId);
    if (!mode || saved.version !== VERSION || !isWhole(saved.start, mode)) return null;
    const history: Match[] = [];
    let match: Match = { ...saved.start, mode };
    for (const step of saved.steps as Step[]) {
      history.push(match);
      match = follow(match, step);
    }
    return { match, history };
  } catch {
    return null;
  }
}

/** The lines of the list that this app can show; anything else is left out */
export function textToPastGames(text: string | null): PastGame[] {
  try {
    const saved: unknown = JSON.parse(text ?? '[]');
    if (!Array.isArray(saved)) return [];
    return saved
      .filter(game => game !== null && typeof game === 'object')
      .map(({ level, ...game }) => ({ ...game, seats: readPlayers(game.seats, level) }))
      .filter(
        game =>
          typeof game.id === 'string' &&
          Number.isFinite(game.endedAt) &&
          findMode(game.modeId) !== undefined &&
          game.seats !== null &&
          ['win', 'loss', 'draw'].includes(game.outcome)
      )
      .slice(0, PAST_GAMES_LIMIT);
  } catch {
    return [];
  }
}
