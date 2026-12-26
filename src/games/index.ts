/**
 * The games that plug into the app through the contract in types.ts. Dark chess, which came
 * first, still has its own store and screens.
 */

import type { GameDefinition } from './types';
import tanQi from './tan-qi';
import threeCheckers from './three-checkers';
import threeLuzhanqi from './three-luzhanqi';
import threeReversi from './three-reversi';
import threeXiangqi from './three-xiangqi';

/** The app never looks inside a state or an action, so it does not care what they are */
export type AnyGame = GameDefinition<any, any>;

/** The id of dark chess, which is not one of the games that plug in */
export const DARK_CHESS = 'dark-chess';

export const BOARD_GAMES: AnyGame[] = [
  threeXiangqi,
  threeLuzhanqi,
  threeCheckers,
  threeReversi,
  tanQi,
];

export const findGame = (id: string): AnyGame | undefined =>
  BOARD_GAMES.find(game => game.id === id);
