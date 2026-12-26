/**
 * What a room needs from a game: to run it where the room was opened, and to follow it elsewhere.
 * Everything that leaves this phone is what one player may see, and nothing more.
 */

import { GAME_MODES } from '../core/GameModes';
import { readAction, toPublicPositions } from '../core/PublicView';
import { DARK_CHESS } from '../games';
import { modeFor, useGameStore } from './gameStore';
import { gameToText, textToGame } from './pastGames';
import type { Player } from './seats';

export interface News {
  /** What `toText` gave on the other phone */
  text: string;
  /** From the first position on, instead of only the last action */
  isWhole: boolean;
  /** Another game than the one followed so far */
  isNew: boolean;
  /** As this phone sees them: one of them is 'you' */
  players: Player[];
  askHost: (action: unknown, turn: number) => void;
}

export interface RoomGame {
  id: string;
  /** Positions of another version cannot be read */
  version: number;

  // Where the game is run
  /** Player 0 always begins, so for somebody else to begin the players are numbered anew */
  startsWithFirst: boolean;
  start: (players: Player[], firstPlayer: number) => void;
  /** Something was played, or seats changed. `isStep` when it was one action of the same game. */
  watch: (onChange: (isStep: boolean) => void) => () => void;
  /** The whole game, or its last action, as one player may see it */
  toText: (player: number, isWhole: boolean) => string;
  /** False when it is not their turn, or not an action at all */
  playFor: (player: number, action: unknown, turn: number) => boolean;
  replaceWithComputer: (player: number) => void;
  returnToGuest: (player: number) => void;

  // Everywhere
  look: () => { players: Player[]; turn: number; isEnded: boolean } | null;
  /** False when it does not fit what is here, or cannot be read */
  follow: (news: News) => boolean;
  /** Back to what this phone was playing by itself */
  leave: () => void;
}

const darkChess: RoomGame = {
  id: DARK_CHESS,
  version: 1,

  startsWithFirst: false,
  start: (players, firstPlayer) =>
    useGameStore.getState().startApart(modeFor(players), players, firstPlayer),
  watch: onChange =>
    useGameStore.subscribe((state, before) => {
      if (!state.isApart || !state.match) return;
      if (state.match === before.match && state.seats === before.seats) return;
      const isStep = state.gameId === before.gameId && state.seats === before.seats;
      onChange(isStep && state.match.status !== 'ended');
    }),
  toText: (_, isWhole) => {
    const { match, history } = useGameStore.getState();
    // Nobody may see what lies face down, so everybody gets the same
    const shown = toPublicPositions([...(isWhole ? history : history.slice(-1)), match!]);
    return gameToText({ match: shown[shown.length - 1], history: shown.slice(0, -1) });
  },
  playFor: (player, data, turn) => {
    const { match, playFor } = useGameStore.getState();
    const action = readAction(data);
    return action !== null && turn === (match?.turnCount ?? 0) && playFor(player, action);
  },
  replaceWithComputer: player => useGameStore.getState().replaceWithComputer(player),
  returnToGuest: player => useGameStore.getState().returnToGuest(player),

  look: () => {
    const { match, seats, isApart } = useGameStore.getState();
    if (!match || !isApart) return null;
    return { players: seats, turn: match.turnCount ?? 0, isEnded: match.status === 'ended' };
  },
  follow: ({ text, isWhole, isNew, players, askHost }) => {
    const sent = textToGame(text);
    const mode = Object.values(GAME_MODES).find(({ id }) => id === sent?.match.mode.id);
    if (!sent || mode?.playerCount !== players.length) return false;
    const { match, history, follow } = useGameStore.getState();
    const isNext = !isNew && match && sent.history[0]?.turnCount === match.turnCount;
    if (!isWhole && !isNext) return false;
    const course = isWhole ? sent.history : [...history, match!];
    follow({ match: sent.match, history: course, seats: players, isNew, askHost });
    return true;
  },
  leave: () => useGameStore.getState().endApart(),
};

const ROOM_GAMES: RoomGame[] = [darkChess];

export const findRoomGame = (id: unknown): RoomGame | undefined =>
  ROOM_GAMES.find(game => game.id === id);
