/**
 * What a phone says about the game in its room, in terms of the games here. Every room version
 * says it in its own way.
 */

import type { Match } from '../../core/types';
import type { AnyGame } from '../../games';
import { ROOM_VERSION } from '../../net/room';
import { textToGame } from '../../store/pastGames';
import { textToPlay } from '../../store/play';
import { readPlayers } from '../../store/seats';
import { OPEN_GAMES } from '../games';
import { QUIET_RULE, classic, fromPublic, threeKingdoms } from '../games/darkChess';
import type { OpenGame } from '../openGame';

export interface News {
  /** Counts the games played in this room */
  number: number;
  game: OpenGame;
  /** Our number in the order of play */
  you: number;
  /** For each player: the seat of their phone in the room */
  phones: number[];
  /** One position more than there are actions, each as we may see it */
  positions: unknown[];
  /** The latest ones, or all. The action is null when somebody prepared in secret. */
  actions: { player: number; action: unknown }[];
  /** Actions since the beginning of the game */
  step: number;
}

export interface Dialect {
  version: number;
  /** Whether this program knows what is played in the room */
  isKnown(about: Record<string, unknown>): boolean;
  /** Null when it cannot be read */
  read(message: Record<string, unknown>, about: Record<string, unknown>): News | null;
}

type Course = Pick<News, 'game' | 'positions' | 'actions' | 'step'> & { players: number };

/** The phone says when a game is over */
const inRoom = (game: OpenGame): OpenGame => ({ ...game, mostSteps: Infinity });

const DARK_CHESS = 'dark-chess';
const DARK_GAMES = [threeKingdoms, classic].map(inRoom);
const PLUG_INS = OPEN_GAMES.filter(({ id }) => DARK_GAMES.every(game => game.id !== id)).map(
  inRoom
);

function readAction({ lastAction }: Match) {
  const { type, playerIndex: player, fromIndex, toIndex } = lastAction!;
  const action = type === 'flip' ? { type, pieceIndex: fromIndex } : { type, fromIndex, toIndex };
  return { player, action };
}

function readDarkChess(text: string, games: OpenGame[]): Course | null {
  const sent = textToGame(text);
  const game = games.find(({ id }) => id === sent?.match.mode.id);
  if (!sent || !game) return null;
  const matches = [...sent.history, sent.match];
  return {
    game,
    positions: matches.map(fromPublic),
    actions: matches.slice(1).map(readAction),
    step: sent.match.turnCount ?? 0,
    players: sent.match.mode.playerCount,
  };
}

function readPlugIn(text: string, game: OpenGame): Omit<Course, 'step'> | null {
  // As much of a game as reading takes; the rest of it draws, which nobody can do here
  const plugIn = {
    id: game.id,
    version: game.stateVersion,
    playerCounts: game.playerCounts,
    describePlayer: game.read,
    engine: { playersToAct: game.playersToAct },
  };
  const play = textToPlay(plugIn as unknown as AnyGame, text, 0);
  // The phone that opened the room chose the board
  const board = play && game.boardOf && game.onBoard?.(game.boardOf(play.state));
  return (
    play && {
      game: board ? inRoom(board) : game,
      positions: [...play.steps.map(({ before }) => before), play.state],
      actions: play.steps.map(({ player, action }) => ({ player, action })),
      players: play.seats.length,
    }
  );
}

const PRESENT: Dialect = {
  version: ROOM_VERSION,
  isKnown: ({ gameId, gameVersion }) =>
    gameId === DARK_CHESS
      ? gameVersion === classic.stateVersion
      : PLUG_INS.some(({ id, stateVersion }) => id === gameId && stateVersion === gameVersion),
  read({ game: number, turn, phones, players, text }, { gameId }) {
    const seats = readPlayers(players, null);
    if (typeof number !== 'number' || typeof turn !== 'number' || typeof text !== 'string') {
      return null;
    }
    if (!seats?.includes('you') || !Array.isArray(phones)) return null;
    const plugIn = PLUG_INS.find(({ id }) => id === gameId);
    const course = plugIn ? readPlugIn(text, plugIn) : readDarkChess(text, DARK_GAMES);
    if (course?.players !== seats.length) return null;
    return { ...course, number, you: seats.indexOf('you'), phones, step: turn };
  },
};

/** Before every game could be played on several phones: classic for two, by their seats */
const classicOnly = (version: number, game: OpenGame): Dialect => ({
  version,
  isKnown: ({ modeId }) => modeId === classic.id,
  read({ game: number, text }) {
    if (typeof number !== 'number' || typeof text !== 'string') return null;
    const course = readDarkChess(text, [game]);
    return course && { ...course, number, you: 1, phones: [0, 1] };
  },
});

/** Where a quiet game goes on for ever */
const OLD_CLASSIC: OpenGame = {
  ...classic,
  rules: players => classic.rules(players).filter(rule => rule !== QUIET_RULE),
};

/**
 * Room versions that can be joined, the present one first: a phone that knows about versions
 * shows its owner when somebody with another one knocks.
 */
export const DIALECTS: Dialect[] = [
  PRESENT,
  classicOnly(2, inRoom(classic)), // 1.1.0 and 1.2.0
  classicOnly(1, inRoom(OLD_CLASSIC)), // Up to test version 3 of December 26
];
