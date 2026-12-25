/**
 * Zustand store for game state management (Multi-mode support)
 */

import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Match, GameMode } from '../core/types';
import { createInitialMatch } from '../core/BoardGenerator';
import { GAME_MODES } from '../core/GameModes';
import { executeFlip, executeMove, executeCapture } from '../core/GameEngine';

interface GameState {
  // Mode management (NEW)
  currentMode: GameMode;
  setMode: (mode: GameMode) => Promise<void>;
  loadPersistedMode: () => Promise<void>;

  // Match state
  match: Match | null;
  error: string | null;

  // Actions
  newMatch: () => void;
  flipPiece: (pieceIndex: number) => void;
  movePiece: (fromIndex: number, toIndex: number) => void;
  capturePiece: (fromIndex: number, toIndex: number) => void;
  reportError: (error: string) => void;
  clearError: () => void;
}

/**
 * Run an engine action. The engine owns turns, the draw counter and match endings;
 * an illegal action leaves the match untouched and only reports the reason.
 */
function applyAction(
  match: Match | null,
  action: (match: Match) => Match
): Pick<GameState, 'error'> & Partial<Pick<GameState, 'match'>> {
  if (!match) {
    return { error: 'No match in progress' };
  }
  try {
    return { match: action(match), error: null };
  } catch (error) {
    return { error: (error as Error).message };
  }
}

export const useGameStore = create<GameState>((set, get) => ({
  // Three Kingdoms is the main mode
  currentMode: GAME_MODES.threeKingdoms,

  // Set current game mode and persist to AsyncStorage
  setMode: async (mode: GameMode) => {
    set({ currentMode: mode });
    try {
      await AsyncStorage.setItem('@dark-chess:current-mode', mode.id);
    } catch (error) {
      console.error('Failed to persist game mode:', error);
    }
  },

  // Load persisted mode from AsyncStorage on app start
  loadPersistedMode: async () => {
    try {
      const modeId = await AsyncStorage.getItem('@dark-chess:current-mode');
      if (modeId === 'classic') {
        set({ currentMode: GAME_MODES.classic });
      } else if (modeId === 'three-kingdoms') {
        set({ currentMode: GAME_MODES.threeKingdoms });
      }
      // If invalid or not found, keep default (Classic)
    } catch (error) {
      console.error('Failed to load persisted game mode:', error);
    }
  },

  match: null,
  error: null,

  // Start new match using current game mode
  newMatch: () => {
    const mode = get().currentMode;
    const match = createInitialMatch(mode);
    set({ match, error: null });
  },

  flipPiece: pieceIndex => set(state => applyAction(state.match, m => executeFlip(m, pieceIndex))),

  movePiece: (fromIndex, toIndex) =>
    set(state => applyAction(state.match, m => executeMove(m, fromIndex, toIndex))),

  capturePiece: (fromIndex, toIndex) =>
    set(state => applyAction(state.match, m => executeCapture(m, fromIndex, toIndex))),

  reportError: error => set({ error }),

  clearError: () => {
    set({ error: null });
  },
}));
