/**
 * 彈棋 - Pull a piece back, let go, and knock the others off the sand; for three or for two
 */

import type { GameDefinition } from '../types';
import { Board } from './Board';
import { chooseAction } from './computer';
import { Emblem } from './Emblem';
import {
  Action,
  LastShot,
  State,
  countPieces,
  engine,
  isFenced,
  isLiningUp,
  playerCountOf,
} from './engine';
import { showingOf } from './film';
import { Shot, simulate } from './physics';
import { rules } from './ruleCards';
import { sidesOf } from './sides';
import { UNITS, ownerOf } from './units';

const shotOf = (before: State, action: Shot): LastShot => ({
  ...action,
  spots: before.spots,
  radius: before.radius,
  isFenced: isFenced(before),
});

const game: GameDefinition<State, Action> = {
  id: 'tan-qi',
  name: '彈棋',
  playerCounts: [3, 2],
  // 2: everybody chooses which pieces to bring
  version: 2,
  hasSecrets: false,

  engine,
  chooseAction,

  describePlayer: (state, player) => ({
    color: sidesOf(playerCountOf(state))[player],
    text: `剩 ${countPieces(state, player)}`,
  }),
  describeAction(before, player, action) {
    if (isLiningUp(action)) return { text: '排好了', sound: 'flip' };
    const { spots, events } = simulate(before.spots, before.kinds, action, shotOf(before, action));
    const fallen = spots.flatMap((spot, piece) => (!spot && before.spots[piece] ? [piece] : []));
    const rivals = fallen.filter(piece => ownerOf(piece) !== player);
    if (rivals.length > 0) return { text: `撞出${rivals.length}顆`, sound: 'capture' };
    if (fallen.length > 0) return { text: '自己掉了', sound: 'capture' };
    const hasHit = events.some(({ kind }) => kind === 'knock');
    return {
      text: `${UNITS[before.kinds[action.piece]].word}${hasHit ? '撞一下' : '沒撞到'}`,
      sound: 'move',
    };
  },
  showingOf: (before, _, action, isByHand) =>
    isLiningUp(action)
      ? { ms: 0, sounds: [{ at: 0, sound: 'move' }] }
      : showingOf(shotOf(before, action), before.kinds, isByHand),

  Emblem,
  Board,
  rules,
};
export default game;
