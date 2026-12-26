/**
 * One line about what just happened or what to do now, at most 15 characters
 */

import { State, TURNS_PER_PLAYER, isTriple } from './engine';
import { SIDE_NAMES, sidesOf } from './sides';

/** Three alike have had names since the Song dynasty */
const TRIPLES = ['滿盆星', '拍板兒', '雁行兒', '堂印', '桃花重五', '碧油'];
/** Turns each in which people are told what to press */
const LESSONS = 2;
/** In the last rounds, say that they are running out */
const LAST_ROUNDS = 5;

export function describeNews(
  { horses, turn, left, lastThrow, lastMove, lost, turnsLeft, count }: State,
  player: number | null,
  isPickedUp: boolean
): string | null {
  const nameOf = (side: number) => SIDE_NAMES[sidesOf(horses.length)[side]];

  if (lastThrow?.moment === count) {
    if (isTriple(lastThrow.dice)) return `${TRIPLES[lastThrow.dice[0] - 1]}！多擲一次`;
    if (left.length === 0) return `${nameOf(lastThrow.player)}馬沒路可走`;
  }
  if (player === null) {
    const isHit = lastMove?.moment === count && lastMove.knocked !== null;
    return isHit ? `${nameOf(lastMove.player)}馬撞回${nameOf(lastMove.knocked!)}馬` : null;
  }

  // The turn would have passed on, had this throw not earned another one
  if (left.length === 0 && lastThrow?.player === turn) return '再擲一次';
  if (left.length === 0 && lost[player] > 0) return `你被撞回 ${lost[player]} 匹馬`;
  const roundsLeft = Math.ceil(turnsLeft / horses.length);
  if (roundsLeft <= LAST_ROUNDS) return `再 ${roundsLeft} 輪就比誰走得遠`;
  if (roundsLeft <= TURNS_PER_PLAYER - LESSONS || left.length === 0) return null;
  return isPickedUp ? '點黃點走過去' : '點一匹馬';
}
