/**
 * What things are called on screen (Traditional Chinese)
 */

import type { ActionNote, PlayerCard, SideColor } from '../types';
import {
  CANNON,
  EMPTY,
  XiangqiAction,
  XiangqiState,
  checkersOf,
  engine,
  kindOf,
  ownerOf,
} from './engine';

export const SIDE_COLORS: SideColor[] = ['red', 'black', 'green'];
const SIDE_NAMES = ['紅方', '黑方', '綠方'];

/** General, guard, elephant, horse, chariot, cannon, soldier: every side has its own characters */
const GLYPHS = ['帥仕相傌俥炮兵', '將士象馬車包卒', '王士象馬車砲卒'];

export const glyphOf = (cell: number): string => GLYPHS[ownerOf(cell)][kindOf(cell)];
export const sideName = (side: number): string => SIDE_NAMES[side];

export function describePlayer(state: XiangqiState, player: number): PlayerCard {
  const left = state.board.filter(cell => cell !== EMPTY && ownerOf(cell) === player).length;
  return { color: SIDE_COLORS[player], text: state.out[player] ? '出局' : `剩 ${left}` };
}

/** Sides in check, the one to move included */
export function sidesInCheck(state: XiangqiState): number[] {
  return state.out.flatMap((isOut, side) =>
    !isOut && checkersOf(state, side).length > 0 ? [side] : []
  );
}

export function describeAction(
  before: XiangqiState,
  player: number,
  action: XiangqiAction
): ActionNote {
  const taken = before.board[action.to];
  const sound = taken === EMPTY ? 'move' : 'capture';
  const after = engine.apply(before, player, action);
  if (after.fallen.length > 0) {
    const { side } = after.fallen[0];
    return { text: `${sideName(side)}出局`, sound };
  }
  const glyph = glyphOf(before.board[action.from]);
  const what = taken === EMPTY ? `走${glyph}` : `${glyph}吃${glyphOf(taken)}`;
  const givesCheck = sidesInCheck(after).some(side => side !== player);
  return { text: givesCheck ? `${taken === EMPTY ? glyph : what}將軍` : what, sound };
}

/** One line about the piece that was touched */
export function describeTouched(
  state: XiangqiState,
  player: number,
  index: number,
  reach: number[]
): string | null {
  const cell = state.board[index];
  const glyph = glyphOf(cell);
  const canTake = reach.some(to => state.board[to] !== EMPTY);
  if (ownerOf(cell) !== player) {
    const marks = canTake ? '能吃圈起來的' : reach.length > 0 ? '能走到這些點' : '現在不能走';
    return `${sideName(ownerOf(cell))}的${glyph}，${marks}`;
  }
  if (reach.length === 0) {
    return checkersOf(state, player).length > 0 ? '要先擋住將軍' : `${glyph}現在不能走`;
  }
  return kindOf(cell) === CANNON ? `${glyph}：隔一顆才能吃` : null;
}

/** Whose pieces just joined this player's */
export function describeJoined({ fallen }: XiangqiState, player: number): string | null {
  const joined = fallen.find(({ heir }) => heir === player);
  return joined ? `${sideName(joined.side)}的棋歸你了` : null;
}

/** One line for the start of a turn, while nothing is touched */
export function describeTurn(state: XiangqiState, player: number): string | null {
  if (checkersOf(state, player).length > 0) return '你被將軍了';
  return describeJoined(state, player);
}
