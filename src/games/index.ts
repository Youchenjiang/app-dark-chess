/**
 * The games that plug into the app through the contract in types.ts. Dark chess, which came
 * first, still has its own store and screens.
 */

import type { GameDefinition } from './types';
import threeCheckers from './three-checkers';

/** The app never looks inside a state or an action, so it does not care what they are */
export type AnyGame = GameDefinition<any, any>;

export const BOARD_GAMES: AnyGame[] = [threeCheckers];

export const findGame = (id: string): AnyGame | undefined =>
  BOARD_GAMES.find(game => game.id === id);
