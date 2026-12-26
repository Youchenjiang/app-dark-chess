/**
 * Zustand store for the games that plug in: who sits at each table, the games being played, and
 * what is remembered between launches. Sound, vibration and pace live with the other settings.
 */

import { create } from 'zustand';
import { AnyGame, BOARD_GAMES, findGame } from '../games';
import type { Level } from '../games/types';
import {
  PastPlay,
  Play,
  areAllOut,
  findComputerToAct,
  findPersonToAct,
  findUndoStep,
  seatsAtTable,
  variantAtTable,
  playToText,
  summarizePlay,
  textToPlay,
} from './play';
import {
  LEVELS,
  Player,
  Seat,
  computersIn,
  isComputer,
  isSolo,
  playersAt,
  readOthers,
} from './seats';
import { recall, remember } from './storage';

/** Results of one person's games against computers */
export interface PlayRecord {
  wins: number;
  losses: number;
  draws: number;
}

export const NO_RECORD: PlayRecord = { wins: 0, losses: 0, draws: 0 };
export const PAST_PLAYS_LIMIT = 20;

/** Kept apart for every game, number of players and mix of levels */
export function playRecordKey(gameId: string, others: Seat[]): string {
  const computers = computersIn(others);
  return `${gameId}:${computers.length + 1}:${LEVELS.filter(l => computers.includes(l)).join('+')}`;
}

const SHARED_KEY = '@tricrown:games';
const playKey = (gameId: string) => `@tricrown:play:${gameId}`;
const pastPlayKey = (id: string) => `@tricrown:past-play:${id}`;
/** Positions a computer remembers, to avoid repeating them */
const RECENT_POSITIONS = 12;
/** Longest a computer may think, so slow phones stay responsive */
const THINKING_LIMIT_MS = 400;

interface BoardGamesState {
  /** The seats to the left and right of the person, by game */
  others: Record<string, Seat[]>;
  setOther: (gameId: string, index: number, seat: Seat) => void;
  /** Id of the chosen board, by game; left out until somebody chooses */
  variants: Record<string, string>;
  setVariant: (gameId: string, variant: string) => void;
  records: Record<string, PlayRecord>;
  /** The latest decided games, newest first */
  pastPlays: PastPlay[];
  /** Read one back; one that cannot be read leaves the list, and the answer is null */
  openPastPlay: (id: string) => Promise<Play | null>;

  /** The latest game of each kind, decided or not */
  plays: Record<string, Play>;
  /** The game that was on the screen last, dark chess included */
  lastGameId: string | null;
  setLastGame: (gameId: string) => void;
  /** What a computer would do in the person's place, once they have asked */
  suggestion: unknown;

  /** Start a game with whoever sits at its table */
  start: (gameId: string) => void;
  /** Start again with the same players and board as the latest game */
  rematch: (gameId: string) => void;
  act: (gameId: string, player: number, action: unknown) => void;
  playComputerTurn: (gameId: string) => void;
  undo: (gameId: string) => void;
  suggest: (gameId: string) => void;
  /** Bring back everything from the last launch */
  restore: () => Promise<void>;
}

function think(game: AnyGame, play: Play, player: number, level: Level): unknown {
  const deadline = Date.now() + THINKING_LIMIT_MS;
  const view = (state: unknown) => game.engine.viewFor(state, player);
  return game.chooseAction(view(play.state), player, level, {
    random: Math.random,
    isPastDeadline: () => Date.now() > deadline,
    recent: play.steps.slice(-RECENT_POSITIONS).map(({ before }) => view(before)),
  });
}

/** A game that has begun and can be gone on with */
export const isPlayUnfinished = (play: Play | undefined): boolean =>
  !!play && play.steps.length > 0 && !findGame(play.gameId)?.engine.result(play.state);

let lastPlayId = 0;

export const useBoardGames = create<BoardGamesState>((set, get) => {
  const saveShared = () => {
    const { others, variants, records, pastPlays, lastGameId } = get();
    remember(SHARED_KEY, JSON.stringify({ others, variants, records, pastPlays, lastGameId }));
  };

  const update = (game: AnyGame, play: Play) => {
    set({ plays: { ...get().plays, [game.id]: play }, suggestion: null });
    remember(playKey(game.id), game.engine.result(play.state) ? null : playToText(game, play));
  };

  /** Add a game to the past ones, in place of the oldest */
  const keep = (game: AnyGame, play: Play) => {
    const endedAt = Date.now();
    const past = summarizePlay(game, play, `${endedAt}-${play.id}`, endedAt);
    const { pastPlays } = get();
    remember(pastPlayKey(past.id), playToText(game, play));
    pastPlays.slice(PAST_PLAYS_LIMIT - 1).forEach(({ id }) => remember(pastPlayKey(id), null));
    set({ pastPlays: [past, ...pastPlays].slice(0, PAST_PLAYS_LIMIT) });
    saveShared();
  };

  /**
   * Count a game of one person against computers once it is decided for them: when they are
   * knocked out, or when the game ends with them still in it
   */
  const recordResult = ({ engine, id }: AnyGame, before: unknown, { seats, state }: Play) => {
    if (!isSolo(seats) || engine.isOut(before, 0)) return;
    const result = engine.result(state);
    const isOut = engine.isOut(state, 0);
    if (!isOut && !result) return;
    const { records } = get();
    const key = playRecordKey(id, seats);
    const record = { ...(records[key] ?? NO_RECORD) };
    if (!isOut && result!.winner === null) record.draws += 1;
    else if (!isOut && result!.winner === 0) record.wins += 1;
    else record.losses += 1;
    set({ records: { ...records, [key]: record } });
    saveShared();
  };

  const begin = (game: AnyGame, seats: Player[], variant?: string) => {
    // Decided for whoever was knocked out and did not watch the rest
    const last = get().plays[game.id];
    if (last && !game.engine.result(last.state) && areAllOut(game, last)) keep(game, last);
    lastPlayId += 1;
    const state = game.engine.start(seats.length, Math.random, variant);
    update(game, { id: lastPlayId, gameId: game.id, seats, state, steps: [] });
  };

  /** Calls back with the game and what is being played of it */
  const withPlay = (gameId: string, use: (game: AnyGame, play: Play) => void) => {
    const game = findGame(gameId);
    const play = get().plays[gameId];
    if (game && play) use(game, play);
  };

  return {
    others: {},
    variants: {},
    records: {},
    pastPlays: [],
    plays: {},
    lastGameId: null,
    suggestion: null,

    setLastGame: lastGameId => {
      set({ lastGameId });
      saveShared();
    },

    setOther: (gameId, index, seat) => {
      const game = findGame(gameId);
      if (!game) return;
      const others = seatsAtTable(game, get().others[gameId]).map((other, i) =>
        i === index ? seat : other
      );
      if (others.every(other => other === 'empty')) return; // Nobody to play with
      set({ others: { ...get().others, [gameId]: others } });
      saveShared();
    },

    setVariant: (gameId, variant) => {
      set({ variants: { ...get().variants, [gameId]: variant } });
      saveShared();
    },

    start: gameId => {
      const game = findGame(gameId);
      if (!game) return;
      const others = seatsAtTable(game, get().others[gameId]);
      begin(game, playersAt(others), variantAtTable(game, get().variants[gameId]));
    },
    rematch: gameId =>
      withPlay(gameId, (game, { seats, state }) => begin(game, seats, game.variantOf?.(state))),

    act: (gameId, player, action) =>
      withPlay(gameId, (game, play) => {
        let state: unknown;
        try {
          state = game.engine.apply(play.state, player, action);
        } catch (error) {
          console.warn('Not a legal action', error); // Boards offer only what can be done
          return;
        }
        const next = {
          ...play,
          state,
          steps: [...play.steps, { player, action, before: play.state }],
        };
        update(game, next);
        recordResult(game, play.state, next);
        if (game.engine.result(state)) keep(game, next);
      }),

    playComputerTurn: gameId =>
      withPlay(gameId, (game, play) => {
        const player = findComputerToAct(game, play);
        if (player === null) return;
        const level = play.seats[player];
        if (isComputer(level)) get().act(gameId, player, think(game, play, player, level));
      }),

    suggest: gameId =>
      withPlay(gameId, (game, play) => {
        const player = findPersonToAct(game, play);
        if (player !== null) set({ suggestion: think(game, play, player, 'hard') });
      }),

    undo: gameId =>
      withPlay(gameId, (game, play) => {
        const index = findUndoStep(game, play);
        if (index < 0) return;
        update(game, {
          ...play,
          state: play.steps[index].before,
          steps: play.steps.slice(0, index),
        });
      }),

    openPastPlay: async id => {
      const past = get().pastPlays.find(play => play.id === id);
      const game = past && findGame(past.gameId);
      const play = game ? textToPlay(game, await recall(pastPlayKey(id)), 0) : null;
      if (!play) {
        set({ pastPlays: get().pastPlays.filter(other => other.id !== id) });
        saveShared();
        remember(pastPlayKey(id), null);
      }
      return play;
    },

    restore: async () => {
      const texts = await Promise.all(BOARD_GAMES.map(({ id }) => recall(playKey(id))));
      const plays: Record<string, Play> = {};
      BOARD_GAMES.forEach((game, i) => {
        const play = textToPlay(game, texts[i], ++lastPlayId);
        if (play) plays[game.id] = play;
      });
      set({ plays: { ...plays, ...get().plays } });

      try {
        const shared = JSON.parse((await recall(SHARED_KEY)) ?? '{}');
        const others = Object.entries(shared.others ?? {}).map(([id, seats]) => [
          id,
          readOthers({ others: Array.isArray(seats) ? seats : [] }),
        ]);
        const pastPlays: PastPlay[] = Array.isArray(shared.pastPlays) ? shared.pastPlays : [];
        set({
          others: Object.fromEntries(others),
          // One that is unknown by now gives way to the usual board
          variants: shared.variants ?? {},
          records: shared.records ?? {},
          lastGameId: typeof shared.lastGameId === 'string' ? shared.lastGameId : null,
          // Games this version does not know, or whose old positions it cannot show, are left out
          pastPlays: pastPlays.filter(
            past => typeof past?.id === 'string' && findGame(past.gameId)?.version === past.version
          ),
        });
      } catch (error) {
        console.warn('Could not read the choices for the other games', error);
      }
    },
  };
});
