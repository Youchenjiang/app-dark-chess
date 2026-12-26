/**
 * Zustand store: the match being played, who plays it, and what is remembered between launches
 */

import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Action, GameMode, Match } from '../core/types';
import { createInitialMatch } from '../core/BoardGenerator';
import { GAME_MODES } from '../core/GameModes';
import { chooseComputerAction, ComputerLevel } from '../core/ComputerPlayer';
import { executeAction } from '../core/GameEngine';
import { deserializeGame, serializeGame } from './savedGame';

export type Opponent = 'computer' | 'people';
export type Seat = 'human' | 'computer';

/** Results of a person's games against the computer */
export interface GameRecord {
  wins: number;
  losses: number;
  draws: number;
}

export const NO_GAMES: GameRecord = { wins: 0, losses: 0, draws: 0 };

/** Records are kept apart for every mode and level, and for computers that team up */
export const recordKey = (modeId: string, level: ComputerLevel, teamsUp = false) =>
  `${modeId}:${level}${teamsUp ? ':team' : ''}`;

/** Teaming up takes one person and two computers */
export const canTeamUp = (mode: GameMode, opponent: Opponent) =>
  opponent === 'computer' && mode.playerCount > 2;

const RECORDS_KEY = '@dark-chess:records';
const SETTINGS_KEY = '@dark-chess:settings';
const SAVED_GAME_KEY = '@dark-chess:saved-game';
/** Turns the computer remembers, to avoid repeating positions */
const RECENT_TURNS = 12;
/** Longest the computer may think, so slow phones stay responsive */
const THINKING_LIMIT_MS = 400;

interface GameState {
  // Choices for the next game
  currentMode: GameMode;
  opponent: Opponent;
  level: ComputerLevel;
  setMode: (mode: GameMode) => void;
  setOpponent: (opponent: Opponent) => void;
  setLevel: (level: ComputerLevel) => void;
  /** Two computers go for the person first; only used where `canTeamUp` */
  teamsUp: boolean;
  setTeamsUp: (teamsUp: boolean) => void;
  vibrates: boolean;
  setVibrates: (vibrates: boolean) => void;
  /** Modes whose short introduction has been shown */
  introducedModeIds: string[];
  markIntroduced: (modeId: string) => void;
  /** Bring back the choices and the unfinished game from the last launch */
  restore: () => Promise<void>;

  records: Record<string, GameRecord>;

  // The game being played
  /** Changes with every new game. Pieces keep their ids, so this is what tells games apart. */
  gameId: number;
  match: Match | null;
  seats: Seat[];
  matchLevel: ComputerLevel;
  matchTeamsUp: boolean;
  /** Earlier states of this match, oldest first */
  history: Match[];
  /** What the computer would do in the person's place, once they have asked */
  suggestion: Action | null;
  error: string | null;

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

/**
 * Where undo goes back to: the last time a person was about to play.
 * Returns -1 when there is nothing to undo, or when that play turned a piece over,
 * because nobody can forget what they saw.
 */
export function findUndoIndex({ history, match, seats }: UndoState): number {
  if (isPersonOut({ match, seats })) return -1; // Their game is already counted as lost
  let index = history.length - 1;
  while (index >= 0 && seats[history[index].currentPlayerIndex] === 'computer') index--;
  if (index < 0) return -1;
  const after = history[index + 1] ?? match;
  return after?.lastAction?.type === 'flip' ? -1 : index;
}
type UndoState = Pick<GameState, 'history' | 'match' | 'seats'>;

/** Has the person facing computers been knocked out? */
export function isPersonOut({ match, seats }: Pick<GameState, 'match' | 'seats'>): boolean {
  const ownFactionId = match?.playerFactionMap[0];
  return (
    !!ownFactionId && seats.includes('computer') && !match!.activeFactions.includes(ownFactionId)
  );
}

function seatsFor(mode: GameMode, opponent: Opponent): Seat[] {
  return Array.from({ length: mode.playerCount }, (_, player) =>
    opponent === 'computer' && player > 0 ? 'computer' : 'human'
  );
}

function think(
  match: Match,
  history: Match[],
  level: ComputerLevel,
  targetFactionId: string | null = null
): Action {
  const deadline = Date.now() + THINKING_LIMIT_MS;
  return chooseComputerAction(match, level, {
    recentBoards: history.slice(-RECENT_TURNS).map(m => m.board),
    targetFactionId,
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
    const { currentMode, opponent, level, teamsUp, vibrates, introducedModeIds } = get();
    remember(
      SETTINGS_KEY,
      JSON.stringify({
        modeId: currentMode.id,
        opponent,
        level,
        teamsUp,
        vibrates,
        introducedModeIds,
      })
    );
  };

  const saveGame = () => {
    const { match, history, seats, matchLevel, matchTeamsUp } = get();
    const isWorthKeeping = match !== null && match.status !== 'ended';
    remember(
      SAVED_GAME_KEY,
      isWorthKeeping ? serializeGame({ match, history, seats, matchLevel, matchTeamsUp }) : null
    );
  };

  const start = (
    mode: GameMode,
    seats: Seat[],
    matchLevel: ComputerLevel,
    matchTeamsUp: boolean
  ) => {
    set({
      gameId: get().gameId + 1,
      match: createInitialMatch(mode),
      seats,
      matchLevel,
      matchTeamsUp,
      history: [],
      suggestion: null,
      error: null,
    });
    saveGame();
  };

  /**
   * Count a game against the computer once it is decided for the person, who always sits
   * first: when they are knocked out, or when the game ends with them still in it
   */
  const recordResult = () => {
    const { match, seats, matchLevel, matchTeamsUp, records } = get();
    const ownFactionId = match?.playerFactionMap[0];
    if (!match || !ownFactionId || !seats.includes('computer')) return;

    const isOutNow = match.lastAction?.eliminatedFactionIds.includes(ownFactionId);
    const isEndedWithPerson =
      match.status === 'ended' && match.activeFactions.includes(ownFactionId);
    if (!isOutNow && !isEndedWithPerson) return;

    const key = recordKey(match.mode.id, matchLevel, matchTeamsUp);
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
    const { match, history } = get();
    if (!match) {
      set({ error: 'No match in progress' });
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
    saveGame();
  };

  return {
    currentMode: GAME_MODES.threeKingdoms,
    opponent: 'computer',
    level: 'normal',
    teamsUp: false,
    vibrates: true,
    introducedModeIds: [],
    records: {},

    setMode: currentMode => {
      set({ currentMode });
      saveSettings();
    },
    setOpponent: opponent => {
      set({ opponent });
      saveSettings();
    },
    setLevel: level => {
      set({ level });
      saveSettings();
    },

    setTeamsUp: teamsUp => {
      set({ teamsUp });
      saveSettings();
    },
    markIntroduced: modeId => {
      set({ introducedModeIds: [...get().introducedModeIds, modeId] });
      saveSettings();
    },
    setVibrates: vibrates => {
      set({ vibrates });
      saveSettings();
    },

    restore: async () => {
      try {
        const [settingsText, gameText, recordsText] = await Promise.all([
          AsyncStorage.getItem(SETTINGS_KEY),
          AsyncStorage.getItem(SAVED_GAME_KEY),
          AsyncStorage.getItem(RECORDS_KEY),
        ]);
        if (settingsText) {
          const saved = JSON.parse(settingsText);
          const mode = Object.values(GAME_MODES).find(m => m.id === saved.modeId);
          set({
            currentMode: mode ?? get().currentMode,
            opponent: saved.opponent === 'people' ? 'people' : 'computer',
            teamsUp: saved.teamsUp === true,
            vibrates: saved.vibrates !== false,
            introducedModeIds: Array.isArray(saved.introducedModeIds)
              ? saved.introducedModeIds
              : [],
            level: ['easy', 'normal', 'hard'].includes(saved.level) ? saved.level : 'normal',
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
    matchLevel: 'normal',
    matchTeamsUp: false,
    history: [],
    suggestion: null,
    error: null,

    newMatch: () => {
      const { currentMode, opponent, level, teamsUp } = get();
      const isTeam = teamsUp && canTeamUp(currentMode, opponent);
      start(currentMode, seatsFor(currentMode, opponent), level, isTeam);
    },

    rematch: () => {
      const { match, seats, matchLevel, matchTeamsUp } = get();
      if (match) start(match.mode, seats, matchLevel, matchTeamsUp);
    },

    flipPiece: pieceIndex => play({ type: 'flip', pieceIndex }),
    movePiece: (fromIndex, toIndex) => play({ type: 'move', fromIndex, toIndex }),
    capturePiece: (fromIndex, toIndex) => play({ type: 'capture', fromIndex, toIndex }),

    playComputerTurn: () => {
      const { match, seats, matchLevel, matchTeamsUp, history } = get();
      if (!match || match.status === 'ended') return;
      if (seats[match.currentPlayerIndex] !== 'computer') return;

      // The person always sits first
      play(think(match, history, matchLevel, matchTeamsUp ? match.playerFactionMap[0] : null));
    },

    suggest: () => {
      const { match, seats, history } = get();
      if (!match || match.status === 'ended') return;
      if (seats[match.currentPlayerIndex] === 'computer') return;
      set({ suggestion: think(match, history, 'hard') });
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
