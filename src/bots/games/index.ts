import type { OpenGame } from '../openGame';
import { armyChess } from './armyChess';
import { checkers } from './checkers';
import { classic, threeKingdoms } from './darkChess';
import { reversi } from './reversi';
import { xiangqi } from './xiangqi';

/** Every game that players from outside the app can join */
export const OPEN_GAMES: OpenGame[] = [
  threeKingdoms,
  classic,
  checkers,
  reversi,
  armyChess,
  xiangqi,
];

export const findOpenGame = (id: string): OpenGame | undefined =>
  OPEN_GAMES.find(game => game.id === id);
