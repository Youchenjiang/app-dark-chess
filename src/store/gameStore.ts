/**
 * Zustand store: the match being played, who plays it, and what is remembered between launches
 */

import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Action, FactionColor, GameMode, Match } from '../core/types';
import { createArrangedMatch } from '../core/BoardGenerator';
import { GAME_MODES } from '../core/GameModes';
import { chooseComputerAction, ComputerLevel, ComputerOptions } from '../core/ComputerPlayer';
import { executeAction } from '../core/GameEngine';
import { validateAction, withPlainIds } from '../core/PublicView';
import {
  PAST_GAMES_LIMIT,
  PastGame,
  ReplayGame,
  gameToText,
  summarizeGame,
  textToGame,
  textToPastGames,
} from './pastGames';
import { deserializeGame, serializeGame } from './savedGame';
import {
  Player,
  Seat,
  LEVELS,
  canTeamUp,
  computersIn,
  isComputer,
  isSolo,
  playersAt,
  readOthers,
} from './seats';

/** How long the computers wait before they play */
export type Pace = 'slow' | 'normal' | 'fast';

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

export const NO_CHEAT: Cheat = { color: null, order: 0, peeks: false, computerPeeks: false };

/** Colours a person can pick, in the order they are listed */
export const SIDE_COLORS: Record<string, FactionColor[]> = {
  'three-kingdoms': ['green', 'red', 'black'],
  classic: ['red', 'black'],
};

/** The same choice in a mode that may have fewer sides and players */
export function fitCheat(cheat: Cheat, mode: GameMode): Cheat {
  const { color, order } = cheat;
  return {
    ...cheat,
    color: color !== null && SIDE_COLORS[mode.id].includes(color) ? color : null,
    order: Math.min(order, mode.playerCount - 1),
  };
}

/** Results of a person's games against the computer */
export interface GameRecord {
  wins: number;
  losses: number;
  draws: number;
}

export const NO_GAMES: GameRecord = { wins: 0, losses: 0, draws: 0 };

/** Records are kept apart for every mode and set of levels, and for computers that team up */
export function recordKey(modeId: string, seats: Seat[], teamsUp = false): string {
  const computers = computersIn(seats);
  const levels = LEVELS.filter(level => computers.includes(level)).join('+');
  return `${modeId}:${levels}${teamsUp ? ':team' : ''}`;
}

/** Three play Three Kingdoms, and an empty seat makes it the classic game for two */
export const modeFor = (others: Seat[]): GameMode =>
  others.includes('empty') ? GAME_MODES.classic : GAME_MODES.threeKingdoms;

/** A game that has begun and can be gone on with */
export const isUnfinished = ({ match }: Pick<GameState, 'match'>): boolean =>
  match !== null && match.status !== 'ended' && (match.turnCount ?? 0) > 0;

type NextGame = Pick<GameState, 'seats' | 'matchTeamsUp' | 'matchCheat'>;

/** What the choices from the menu come to */
function nextGame(choices: Pick<GameState, 'others' | 'teamsUp' | 'cheats' | 'cheat'>) {
  const { others, teamsUp, cheats, cheat } = choices;
  const mode = modeFor(others);
  const game: NextGame = {
    seats: playersAt(others),
    matchTeamsUp: teamsUp && canTeamUp(others),
    matchCheat: cheats && others.some(isComputer) ? fitCheat(cheat, mode) : null,
  };
  return { mode, ...game };
}

/** Whether a new game would be another one than the game being played */
export function hasNewChoices(state: GameState): boolean {
  const { seats, matchTeamsUp, matchCheat } = nextGame(state);
  const cheatOf = (cheat: Cheat | null) =>
    cheat && [cheat.color, cheat.order, cheat.peeks, cheat.computerPeeks].join();
  return (
    seats.join() !== state.seats.join() ||
    matchTeamsUp !== state.matchTeamsUp ||
    cheatOf(matchCheat) !== cheatOf(state.matchCheat)
  );
}

const RECORDS_KEY = '@dark-chess:records';
const SETTINGS_KEY = '@dark-chess:settings';
const SAVED_GAME_KEY = '@dark-chess:saved-game';
const PAST_GAMES_KEY = '@dark-chess:past-games';
/** Each game has its own key, so the list opens without reading them all */
const pastGameKey = (id: string) => `@dark-chess:past-game:${id}`;
/** Turns the computer remembers, to avoid repeating positions */
const RECENT_TURNS = 12;
/** Longest the computer may think, so slow phones stay responsive */
const THINKING_LIMIT_MS = 400;

interface GameState {
  // Choices for the next game
  /** The seats to the left and right of the person, who play second and third */
  others: Seat[];
  setOther: (index: number, seat: Seat) => void;
  /** Two computers go for the person first; only used where `canTeamUp` */
  teamsUp: boolean;
  setTeamsUp: (teamsUp: boolean) => void;
  /** Cheat mode lets a person facing computers pick their side and place in the order */
  cheats: boolean;
  setCheats: (cheats: boolean) => void;
  cheat: Cheat;
  setCheat: (cheat: Cheat) => void;
  // Settings, which apply at once
  sounds: boolean;
  setSounds: (sounds: boolean) => void;
  vibrates: boolean;
  setVibrates: (vibrates: boolean) => void;
  /** Marks on the pieces, for people who cannot tell the colours apart */
  marksSides: boolean;
  setMarksSides: (marksSides: boolean) => void;
  pace: Pace;
  setPace: (pace: Pace) => void;
  /** Modes whose short introduction has been shown */
  introducedModeIds: string[];
  markIntroduced: (modeId: string) => void;
  /** Bring back the choices and the unfinished game from the last launch */
  restore: () => Promise<void>;

  records: Record<string, GameRecord>;
  /** The latest decided games, newest first */
  pastGames: PastGame[];
  /** Read one of them back; a game that cannot be read leaves the list, and the answer is null */
  openPastGame: (id: string) => Promise<ReplayGame | null>;

  // The game being played
  /** Changes with every new game. Pieces keep their ids, so this is what tells games apart. */
  gameId: number;
  match: Match | null;
  /** The players in the order they act; the person holding the phone is player 0 */
  seats: Player[];
  matchTeamsUp: boolean;
  /** What was picked for this game; null in normal mode. Such games stay off the record. */
  matchCheat: Cheat | null;
  /** Earlier states of this match, oldest first */
  history: Match[];
  /** What the computer would do in the person's place, once they have asked */
  suggestion: Action | null;
  error: string | null;
  /**
   * Played with other phones. Such a game stays off the record, and leaves the unfinished game of
   * this phone alone.
   */
  isApart: boolean;
  /** Set while another phone runs the match: passes an action on to it, with the turn it is for */
  askHost: ((action: Action, turn: number) => void) | null;
  /** An action was passed on and its outcome is not here yet */
  isAsking: boolean;

  /** Start a game with other phones that this phone runs. This phone is player 0. */
  startApart: (mode: GameMode, seats: Player[], firstPlayer: number) => void;
  /** Follow a match that another phone runs, from the beginning of a game or from any later point */
  follow: (game: FollowedGame) => void;
  /** Play for someone on another phone; false when it is not their turn or not a legal action */
  playFor: (player: number, action: Action) => boolean;
  /** Let a computer go on for a player who is gone */
  replaceWithComputer: (player: number) => void;
  /** They are back, and play on themselves */
  returnToGuest: (player: number) => void;
  /** Leave the game with other phones and bring back this phone's own */
  endApart: () => void;

  /** Start a game with the choices from the menu */
  newMatch: () => void;
  /** Start again with the same mode, players and level as the current game */
  rematch: () => void;
  flipPiece: (pieceIndex: number) => void;
  movePiece: (fromIndex: number, toIndex: number) => void;
  capturePiece: (fromIndex: number, toIndex: number) => void;
  playComputerTurn: () => void;
  undo: () => void;
  suggest: () => void;
  clearError: () => void;
}

/** What a phone that does not run the match itself is told about it */
export interface FollowedGame extends Pick<ReplayGame, 'match' | 'history'> {
  seats: Player[];
  /** The first position of a new game, rather than the course of the one being played */
  isNew: boolean;
  askHost: (action: Action, turn: number) => void;
}

/**
 * Where undo goes back to: the last time a person was about to play.
 * Returns -1 when there is nothing to undo, or when that play turned a piece over,
 * because nobody can forget what they saw.
 */
export function findUndoIndex({ history, match, seats }: UndoState): number {
  if (areAllOut({ match, seats })) return -1; // The game is already counted as lost
  let index = history.length - 1;
  while (index >= 0 && isComputer(seats[history[index].currentPlayerIndex])) index--;
  if (index < 0) return -1;
  const after = history[index + 1] ?? match;
  return after?.lastAction?.type === 'flip' ? -1 : index;
}
type UndoState = Pick<GameState, 'history' | 'match' | 'seats'>;

/** Has everyone who faces the computers been knocked out? */
export function areAllOut({ match, seats }: Pick<GameState, 'match' | 'seats'>): boolean {
  if (!match || !seats.some(isComputer)) return false;
  return seats.every((seat, player) => {
    const factionId = match.playerFactionMap[player];
    return isComputer(seat) || (!!factionId && !match.activeFactions.includes(factionId));
  });
}

function think(
  match: Match,
  history: Match[],
  level: ComputerLevel,
  options: Pick<ComputerOptions, 'targetFactionId' | 'peeks'>
): Action {
  const deadline = Date.now() + THINKING_LIMIT_MS;
  return chooseComputerAction(match, level, {
    recentBoards: history.slice(-RECENT_TURNS).map(m => m.board),
    ...options,
    isPastDeadline: () => Date.now() > deadline,
  });
}

/** Write in the background; the game goes on if the phone cannot store it */
function remember(key: string, value: string | null): void {
  const write = value === null ? AsyncStorage.removeItem(key) : AsyncStorage.setItem(key, value);
  write.catch(error => console.warn('Could not save', key, error));
}

export const useGameStore = create<GameState>((set, get) => {
  const saveSettings = () => {
    const { others, teamsUp, cheats, cheat } = get();
    const { sounds, vibrates, marksSides, pace, introducedModeIds } = get();
    remember(
      SETTINGS_KEY,
      JSON.stringify({
        others,
        teamsUp,
        cheats,
        cheat,
        sounds,
        vibrates,
        marksSides,
        pace,
        introducedModeIds,
      })
    );
  };

  /** This phone's own game, while it is away in one with other phones */
  let ownGame: Pick<
    GameState,
    'match' | 'history' | 'seats' | 'matchTeamsUp' | 'matchCheat'
  > | null = null;

  /** Put the own game aside, unless that has been done */
  const stepAside = () => {
    if (get().isApart) return;
    const { match, history, seats, matchTeamsUp, matchCheat } = get();
    ownGame = { match, history, seats, matchTeamsUp, matchCheat };
  };
  const APART = {
    isApart: true,
    isAsking: false,
    matchTeamsUp: false,
    matchCheat: null,
    suggestion: null,
    error: null,
  } as const;

  const saveGame = () => {
    if (get().isApart) return;
    const { match, history, seats, matchTeamsUp, matchCheat } = get();
    const isWorthKeeping = match !== null && match.status !== 'ended';
    remember(
      SAVED_GAME_KEY,
      isWorthKeeping ? serializeGame({ match, history, seats, matchTeamsUp, matchCheat }) : null
    );
  };

  /** Add the game being played to the past games, in place of the oldest */
  const keepGame = () => {
    const { match, history, seats, matchTeamsUp, matchCheat, pastGames, gameId } = get();
    if (!match) return;
    const endedAt = Date.now();
    const game = summarizeGame(match, {
      id: `${endedAt}-${gameId}`,
      endedAt,
      seats,
      teamsUp: matchTeamsUp,
      cheat: matchCheat,
    });
    let text: string;
    try {
      text = gameToText({ match, history });
    } catch (error) {
      console.warn('Could not keep the game', error); // The game itself goes on
      return;
    }
    remember(pastGameKey(game.id), text);
    pastGames.slice(PAST_GAMES_LIMIT - 1).forEach(({ id }) => remember(pastGameKey(id), null));
    set({ pastGames: [game, ...pastGames].slice(0, PAST_GAMES_LIMIT) });
    remember(PAST_GAMES_KEY, JSON.stringify(get().pastGames));
  };

  const start = (
    mode: GameMode,
    seats: Player[],
    matchTeamsUp: boolean,
    matchCheat: Cheat | null
  ) => {
    // Decided for whoever was knocked out and did not watch the rest
    if (get().match?.status !== 'ended' && areAllOut(get())) keepGame();

    const { color, order } = matchCheat ?? NO_CHEAT;
    set({
      gameId: get().gameId + 1,
      // The person is always player 0, so who starts is what sets their place
      match: createArrangedMatch(mode, {
        firstPlayer: (mode.playerCount - order) % mode.playerCount,
        ownColor: color,
      }),
      seats,
      matchTeamsUp,
      matchCheat,
      history: [],
      suggestion: null,
      error: null,
    });
    saveGame();
  };

  /**
   * Count a normal game of one person against computers once it is decided for them:
   * when they are knocked out, or when the game ends with them still in it
   */
  const recordResult = () => {
    const { match, seats, matchTeamsUp, matchCheat, records } = get();
    const ownFactionId = match?.playerFactionMap[0];
    if (get().isApart || !match || !ownFactionId || !isSolo(seats) || matchCheat) return;

    const isOutNow = match.lastAction?.eliminatedFactionIds.includes(ownFactionId);
    const isEndedWithPerson =
      match.status === 'ended' && match.activeFactions.includes(ownFactionId);
    if (!isOutNow && !isEndedWithPerson) return;

    const key = recordKey(match.mode.id, seats, matchTeamsUp);
    const record = { ...(records[key] ?? NO_GAMES) };
    if (isOutNow) record.losses += 1;
    else if (match.winner === null) record.draws += 1;
    else if (match.winner === ownFactionId) record.wins += 1;
    else record.losses += 1; // Still playing, but another side captured more
    set({ records: { ...records, [key]: record } });
    remember(RECORDS_KEY, JSON.stringify(get().records));
  };

  /**
   * Run an action through the engine. The engine owns turns, the draw counter and endings;
   * an illegal action leaves the match untouched and only reports the reason.
   */
  const play = (action: Action) => {
    const { match, history, askHost, isAsking } = get();
    if (!match) {
      set({ error: 'No match in progress' });
      return;
    }
    if (askHost) {
      if (isAsking) return;
      const { isValid, error } = validateAction(match, action);
      set(isValid ? { isAsking: true, error: null } : { error });
      if (isValid) askHost(action, match.turnCount ?? 0);
      return;
    }
    let next: Match;
    try {
      next = executeAction(match, action);
    } catch (error) {
      set({ error: (error as Error).message });
      return;
    }
    set({ match: next, history: [...history, match], suggestion: null, error: null });
    recordResult();
    if (next.status === 'ended') keepGame();
    saveGame();
  };

  const setSeat = (player: number, seat: Player) =>
    set({ seats: get().seats.map((old, i) => (i === player ? seat : old)) });

  return {
    others: ['normal', 'normal'],
    teamsUp: false,
    cheats: false,
    cheat: NO_CHEAT,
    sounds: true,
    vibrates: true,
    marksSides: false,
    pace: 'normal',
    introducedModeIds: [],
    records: {},
    pastGames: [],

    openPastGame: async id => {
      const summary = get().pastGames.find(game => game.id === id);
      const text = await AsyncStorage.getItem(pastGameKey(id)).catch(() => null);
      const game = textToGame(text);
      if (summary && game) return { ...game, seats: summary.seats, matchCheat: summary.cheat };

      set({ pastGames: get().pastGames.filter(past => past.id !== id) });
      remember(PAST_GAMES_KEY, JSON.stringify(get().pastGames));
      remember(pastGameKey(id), null);
      return null;
    },

    setOther: (index, seat) => {
      const others = get().others.map((other, i) => (i === index ? seat : other));
      if (others.every(other => other === 'empty')) return; // Nobody to play with
      set({ others });
      saveSettings();
    },
    setTeamsUp: teamsUp => {
      set({ teamsUp });
      saveSettings();
    },
    setCheats: cheats => {
      set({ cheats });
      saveSettings();
    },
    setCheat: cheat => {
      set({ cheat });
      saveSettings();
    },
    markIntroduced: modeId => {
      set({ introducedModeIds: [...get().introducedModeIds, modeId] });
      saveSettings();
    },
    setSounds: sounds => {
      set({ sounds });
      saveSettings();
    },
    setPace: pace => {
      set({ pace });
      saveSettings();
    },
    setMarksSides: marksSides => {
      set({ marksSides });
      saveSettings();
    },
    setVibrates: vibrates => {
      set({ vibrates });
      saveSettings();
    },

    restore: async () => {
      try {
        const [settingsText, gameText, recordsText, pastGamesText] = await Promise.all([
          AsyncStorage.getItem(SETTINGS_KEY),
          AsyncStorage.getItem(SAVED_GAME_KEY),
          AsyncStorage.getItem(RECORDS_KEY),
          AsyncStorage.getItem(PAST_GAMES_KEY),
        ]);
        set({ pastGames: textToPastGames(pastGamesText) });
        if (settingsText) {
          const saved = JSON.parse(settingsText);
          set({
            others: readOthers(saved),
            teamsUp: saved.teamsUp === true,
            cheats: saved.cheats === true,
            cheat: { ...NO_CHEAT, ...saved.cheat },
            sounds: saved.sounds !== false,
            vibrates: saved.vibrates !== false,
            marksSides: saved.marksSides === true,
            pace: ['slow', 'normal', 'fast'].includes(saved.pace) ? saved.pace : 'normal',
            introducedModeIds: Array.isArray(saved.introducedModeIds)
              ? saved.introducedModeIds
              : [],
          });
        }
        if (recordsText) {
          set({ records: JSON.parse(recordsText) });
        }
        const game = gameText ? deserializeGame(gameText) : null;
        if (game && !get().match) {
          set({ ...game, error: null });
        }
      } catch (error) {
        console.warn('Could not restore the last game', error);
      }
    },

    gameId: 0,
    match: null,
    seats: [],
    matchTeamsUp: false,
    matchCheat: null,
    history: [],
    suggestion: null,
    error: null,
    isApart: false,
    askHost: null,
    isAsking: false,

    startApart: (mode, seats, firstPlayer) => {
      stepAside();
      set({
        ...APART,
        askHost: null,
        gameId: get().gameId + 1,
        match: withPlainIds(createArrangedMatch(mode, { firstPlayer, ownColor: null })),
        history: [],
        seats,
      });
    },

    follow: ({ match, history, seats, isNew, askHost }) => {
      stepAside();
      const wasEnded = !isNew && get().match?.status === 'ended';
      const gameId = get().gameId + (isNew ? 1 : 0);
      set({ ...APART, askHost, gameId, match, history, seats });
      if (match.status === 'ended' && !wasEnded) keepGame();
    },

    playFor: (player, action) => {
      const { match } = get();
      if (!match || match.status === 'ended' || match.currentPlayerIndex !== player) return false;
      if (!validateAction(match, action).isValid) return false;
      play(action);
      return true;
    },

    replaceWithComputer: player => setSeat(player, 'normal'),
    returnToGuest: player => setSeat(player, 'guest'),

    endApart: () => {
      if (!get().isApart) return;
      set({
        ...ownGame!,
        gameId: get().gameId + 1,
        isApart: false,
        askHost: null,
        isAsking: false,
        suggestion: null,
        error: null,
      });
      ownGame = null;
    },

    newMatch: () => {
      const { mode, seats, matchTeamsUp, matchCheat } = nextGame(get());
      start(mode, seats, matchTeamsUp, matchCheat);
    },

    rematch: () => {
      const { match, seats, matchTeamsUp, matchCheat } = get();
      if (match) start(match.mode, seats, matchTeamsUp, matchCheat);
    },

    flipPiece: pieceIndex => play({ type: 'flip', pieceIndex }),
    movePiece: (fromIndex, toIndex) => play({ type: 'move', fromIndex, toIndex }),
    capturePiece: (fromIndex, toIndex) => play({ type: 'capture', fromIndex, toIndex }),

    playComputerTurn: () => {
      const { match, seats, matchTeamsUp, matchCheat, history, askHost } = get();
      if (!match || match.status === 'ended' || askHost) return; // They play where the match runs
      const level = seats[match.currentPlayerIndex];
      if (!isComputer(level)) return;

      // Computers team up only against one person, who is player 0
      const action = think(match, history, level, {
        targetFactionId: matchTeamsUp ? match.playerFactionMap[0] : null,
        peeks: matchCheat?.computerPeeks,
      });
      play(action);
    },

    suggest: () => {
      const { match, seats, matchCheat, history } = get();
      if (!match || match.status === 'ended') return;
      if (isComputer(seats[match.currentPlayerIndex])) return;
      set({ suggestion: think(match, history, 'hard', { peeks: matchCheat?.peeks }) });
    },

    undo: () => {
      const { history } = get();
      const index = findUndoIndex(get());
      if (index < 0) return;
      set({
        match: history[index],
        history: history.slice(0, index),
        suggestion: null,
        error: null,
      });
      saveGame();
    },

    clearError: () => set({ error: null }),
  };
});
