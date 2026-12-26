/**
 * What a room needs from a game: to run it where the room was opened, and to follow it elsewhere.
 * Everything that leaves this phone is what one player may see, and nothing more.
 */

import { GAME_MODES } from '../core/GameModes';
import { readAction, toPublicPositions } from '../core/PublicView';
import { AnyGame, BOARD_GAMES, DARK_CHESS } from '../games';
import { useBoardGames } from './boardGames';
import { useGameStore } from './gameStore';
import { gameToText, textToGame } from './pastGames';
import { playToText, showPlayTo, textToPlay } from './play';
import type { Player } from './seats';

export interface News {
  /** What `toText` gave on the other phone */
  text: string;
  /** From the first position on, instead of only the last action */
  isWhole: boolean;
  /** Actions played so far, with these */
  turn: number;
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

/** Two play the classic game */
const modeForPlayers = ({ length }: Player[]) =>
  length === 2 ? GAME_MODES.classic : GAME_MODES.threeKingdoms;

const darkChess: RoomGame = {
  id: DARK_CHESS,
  version: 1,

  startsWithFirst: false,
  start: (players, firstPlayer) =>
    useGameStore.getState().startApart(modeForPlayers(players), players, firstPlayer),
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
  follow: ({ text, isWhole, turn, isNew, players, askHost }) => {
    const sent = textToGame(text);
    const mode = Object.values(GAME_MODES).find(({ id }) => id === sent?.match.mode.id);
    if (!sent || mode?.playerCount !== players.length) return false;
    const { match, history, follow } = useGameStore.getState();
    const isNext =
      !isNew && match && sent.history.length === 1 && turn === (match.turnCount ?? 0) + 1;
    if (!isWhole && !isNext) return false;
    const course = isWhole ? sent.history : [...history, match!];
    follow({ match: sent.match, history: course, seats: players, isNew, askHost });
    return true;
  },
  leave: () => useGameStore.getState().endApart(),
};

const plugIn = (game: AnyGame): RoomGame => ({
  id: game.id,
  version: game.version,

  startsWithFirst: true,
  start: players => useBoardGames.getState().startApart(game.id, players),
  watch: onChange =>
    useBoardGames.subscribe(({ apart }, before) => {
      const [now, last] = [apart?.play, before.apart?.play];
      if (!now || now.gameId !== game.id || now === last) return;
      const isStep = now.id === last?.id && now.steps.length === last.steps.length + 1;
      onChange(isStep && !game.engine.result(now.state));
    }),
  toText: (player, isWhole) => {
    const { play } = useBoardGames.getState().apart!;
    if (isWhole) return playToText(game, showPlayTo(game, play, player));
    // What a step may show also depends on the one before it
    const shown = showPlayTo(game, { ...play, steps: play.steps.slice(-2) }, player);
    return playToText(game, { ...shown, steps: shown.steps.slice(-1) });
  },
  playFor: (player, action, turn) => useBoardGames.getState().playFor(player, action, turn),
  replaceWithComputer: player => useBoardGames.getState().replaceWithComputer(player),
  returnToGuest: player => useBoardGames.getState().returnToGuest(player),

  look: () => {
    const play = useBoardGames.getState().apart?.play;
    if (play?.gameId !== game.id) return null;
    const isEnded = game.engine.result(play.state) !== null;
    return { players: play.seats, turn: play.steps.length, isEnded };
  },
  follow: ({ text, isWhole, turn, isNew, players: seats, askHost }) => {
    const sent = textToPlay(game, text, 0);
    if (!sent || sent.seats.length !== seats.length) return false;
    const { apart, follow } = useBoardGames.getState();
    const known = !isNew && apart?.play.gameId === game.id ? apart.play.steps : null;
    const isNext = sent.steps.length === 1 && known?.length === turn - 1;
    if (isWhole ? sent.steps.length !== turn : !isNext) return false;
    const steps = isWhole ? sent.steps : [...known!, ...sent.steps];
    follow({ gameId: game.id, play: { seats, state: sent.state, steps }, isNew, askHost });
    return true;
  },
  leave: () => useBoardGames.getState().endApart(),
});

const ROOM_GAMES: RoomGame[] = [darkChess, ...BOARD_GAMES.map(plugIn)];

export const findRoomGame = (id: unknown): RoomGame | undefined =>
  ROOM_GAMES.find(game => game.id === id);
