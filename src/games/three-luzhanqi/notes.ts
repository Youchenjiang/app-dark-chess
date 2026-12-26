/**
 * The few words of this game
 */

import { ActionNote, PlayerCard } from '../types';
import { SIDE_COLORS } from './ArmyPiece';
import { ArmyAction, ArmyState, NOBODY, homeOf, kindOf, sideOf } from './engine';
import { isBase, isCamp } from './map';
import { BOMB, FLAG, KINDS, KIND_NAMES, MINE, UNKNOWN, clash } from './pieces';

export const countPieces = (state: ArmyState, side: number) =>
  state.board.filter(piece => piece !== NOBODY && sideOf(piece) === side).length;

export const describePlayer = (state: ArmyState, player: number): PlayerCard => ({
  color: SIDE_COLORS[player],
  text: state.out[player] ? '出局' : `剩 ${countPieces(state, player)}`,
});

const CLASH_NOTES = { attacker: '吃掉一顆', defender: '撞輸了', none: '同歸於盡' };

/** Never names a piece, because everybody reads this */
export function describeAction(before: ArmyState, _player: number, action: ArmyAction): ActionNote {
  if (action.type === 'setup') return { text: '擺好了', sound: 'flip' };
  const target = before.board[action.to];
  if (target === NOBODY) {
    const text = isCamp(action.to) ? '進行營' : isBase(action.to) ? '進大本營' : '走棋';
    return { text, sound: 'move' };
  }
  const attacker = kindOf(before, before.board[action.from]);
  const defender = kindOf(before, target);
  if (defender === FLAG) return { text: '奪下軍旗', sound: 'capture' };
  // On another phone, before its holder says how it ended
  if (attacker === UNKNOWN || defender === UNKNOWN) return { text: '交戰', sound: 'capture' };
  return { text: CLASH_NOTES[clash(attacker, defender)], sound: 'capture' };
}

/** What the viewer's own clashes tell about a piece of somebody else, in at most 15 characters */
export function describeRival(state: ArmyState, piece: number, viewer: number): string {
  const kind = kindOf(state, piece);
  if (kind !== UNKNOWN) return KIND_NAMES[kind];

  let beaten = KINDS.length;
  let wins = 0;
  let hasMoved = state.board[homeOf(piece)] !== piece;
  for (const [attacker, defender, outcome] of state.clashes) {
    if (attacker === piece) hasMoved = true;
    const loser = outcome === 'attacker' ? defender : outcome === 'defender' ? attacker : NOBODY;
    if ((attacker !== piece && defender !== piece) || loser === piece) continue;
    wins++;
    const lost = sideOf(loser) === viewer ? kindOf(state, loser) : MINE;
    if (lost !== MINE && lost !== BOMB) beaten = Math.min(beaten, KINDS.indexOf(lost));
  }
  const parts = [hasMoved ? '動過' : '沒動過'];
  if (beaten < KINDS.length) {
    parts.push(`比${KIND_NAMES[KINDS[beaten]]}大${hasMoved ? '' : '，或地雷'}`);
  } else if (wins > 0) {
    parts.push(`贏過 ${wins} 次`);
  }
  return parts.join('，');
}
