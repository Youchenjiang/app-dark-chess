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
  isTimely,
  readSentAction,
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

/** A game with other phones */
export interface ApartPlay {
  play: Play;
  /** Set while another phone runs the game: passes an action on, with the steps it comes after */
  askHost: ((action: unknown, turn: number) => void) | null;
  /** An action was passed on and its outcome is not here yet */
  isAsking: boolean;
}

/** What a phone that does not run the game itself is told about it, through `showPlayTo` */
export interface FollowedPlay {
  gameId: string;
  play: Pick<Play, 'seats' | 'state' | 'steps'>;
  /** The first position of a new game, rather than the course of the one being played */
  isNew: boolean;
  askHost: (action: unknown, turn: number) => void;
}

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
  /**
   * Played with other phones. It takes the place of this phone's own game of that kind, which
   * waits in `plays`, and stays off the record.
   */
  apart: ApartPlay | null;
  /** Start a game with other phones that this phone runs, with 'you' at any place in the order */
  startApart: (gameId: string, seats: Player[]) => void;
  /** Follow a game that another phone runs, from its beginning or from any later point */
  follow: (followed: FollowedPlay) => void;
  /** Play for someone on another phone, who chose after so many steps; false when it cannot be */
  playFor: (player: number, action: unknown, turn: number) => boolean;
  /** Let a computer go on for a player who is gone */
  replaceWithComputer: (player: number) => void;
  /** That player is back */
  returnToGuest: (player: number) => void;
  /** Leave the game with other phones and bring back this phone's own */
  endApart: () => void;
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

/** What is played of a game right now: with other phones, or else on this one */
export const currentPlay = (
  { apart, plays }: Pick<BoardGamesState, 'apart' | 'plays'>,
  gameId: string
): Play | undefined => (apart?.play.gameId === gameId ? apart.play : plays[gameId]);

let lastPlayId = 0;

export const useBoardGames = create<BoardGamesState>((set, get) => {
  const saveShared = () => {
    const { others, variants, records, pastPlays, lastGameId } = get();
    remember(SHARED_KEY, JSON.stringify({ others, variants, records, pastPlays, lastGameId }));
  };

  const update = (game: AnyGame, play: Play) => {
    const { apart } = get();
    if (apart?.play.id === play.id) {
      set({ apart: { ...apart, play, isAsking: false }, suggestion: null });
      return;
    }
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
    if (get().apart || !isSolo(seats) || engine.isOut(before, 0)) return;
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

  /** The next position, or null for an action that is not legal */
  const play = (game: AnyGame, now: Play, player: number, action: unknown): boolean => {
    let state: unknown;
    try {
      state = game.engine.apply(now.state, player, action);
    } catch (error) {
      console.warn('Not a legal action', error); // Boards offer only what can be done
      return false;
    }
    const steps = [...now.steps, { player, action, before: now.state }];
    const next = { ...now, state, steps };
    update(game, next);
    recordResult(game, now.state, next);
    if (game.engine.result(state)) keep(game, next);
    return true;
  };

  const seatApart = (player: number, now: Player) => {
    const { apart } = get();
    if (!apart) return;
    const seats = apart.play.seats.map((seat, i) => (i === player ? now : seat));
    set({ apart: { ...apart, play: { ...apart.play, seats } } });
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
    const play = currentPlay(get(), gameId);
    if (game && play) use(game, play);
  };

  return {
    others: {},
    variants: {},
    records: {},
    pastPlays: [],
    plays: {},
    apart: null,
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

    startApart: (gameId, seats) => {
      const game = findGame(gameId);
      if (!game) return;
      lastPlayId += 1;
      // Other phones learn from the state which board it is
      const variant = variantAtTable(game, get().variants[gameId]);
      const state = game.engine.start(seats.length, Math.random, variant);
      set({
        apart: {
          play: { id: lastPlayId, gameId, seats, state, steps: [] },
          askHost: null,
          isAsking: false,
        },
        suggestion: null,
      });
    },

    follow: ({ gameId, play: { seats, state, steps }, isNew, askHost }) => {
      const game = findGame(gameId);
      if (!game) return;
      const before = get().apart?.play;
      const isSame = !isNew && before?.gameId === gameId;
      if (!isSame) lastPlayId += 1;
      const now = { id: isSame ? before.id : lastPlayId, gameId, seats, state, steps };
      set({ apart: { play: now, askHost, isAsking: false }, suggestion: null });
      const wasEnded = isSame && game.engine.result(before.state) !== null;
      if (game.engine.result(state) && !wasEnded) keep(game, now);
    },

    playFor: (player, action, turn) => {
      const now = get().apart?.play;
      const game = now && findGame(now.gameId);
      if (!game || !game.engine.playersToAct(now.state).includes(player)) return false;
      if (!isTimely(game, now, player, turn)) return false;
      const legal = readSentAction(game, now, player, action);
      return legal !== null && play(game, now, player, legal);
    },

    replaceWithComputer: player => seatApart(player, 'normal'),
    returnToGuest: player => seatApart(player, 'guest'),

    endApart: () => set({ apart: null, suggestion: null }),

    act: (gameId, player, action) =>
      withPlay(gameId, (game, now) => {
        const { apart } = get();
        if (!apart?.askHost || apart.play !== now) {
          play(game, now, player, action);
        } else if (!apart.isAsking) {
          set({ apart: { ...apart, isAsking: true } });
          apart.askHost(action, now.steps.length);
        }
      }),

    playComputerTurn: gameId =>
      withPlay(gameId, (game, play) => {
        const player = findComputerToAct(game, play);
        // Another phone thinks for the computers of its game
        if (player === null || (get().apart?.askHost && get().apart?.play === play)) return;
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
        if (get().apart?.play === play) return; // Not without the others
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
