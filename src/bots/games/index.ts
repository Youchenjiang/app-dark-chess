import type { OpenGame } from '../openGame';
import { armyChess } from './armyChess';
import { checkers } from './checkers';
import { daMa } from './daMa';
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
  daMa,
];

/** Without a board it is on the usual one */
export function findOpenGame(id: string, board?: string): OpenGame | undefined {
  const game = OPEN_GAMES.find(known => known.id === id);
  return board === undefined ? game : game?.onBoard?.(board);
}
