/**
 * 打馬 - The Song dynasty race with three dice, for three or for two, made shorter and simpler
 */

import type { GameDefinition } from '../types';
import { Board } from './Board';
import { chooseAction } from './computer';
import { Emblem } from './Emblem';
import { Action, State, engine, findTarget } from './engine';
import { HOME, STATIONS, isShared } from './path';
import { rules } from './ruleCards';
import { SIDE_NAMES, sidesOf } from './sides';

const game: GameDefinition<State, Action> = {
  id: 'da-ma',
  name: '打馬',
  playerCounts: [3, 2],
  version: 1,
  // Nothing on a side is secret; only where the next throws come from is hidden by `viewFor`
  hasSecrets: false,

  engine,
  chooseAction,

  describePlayer: ({ horses }, player) => ({
    color: sidesOf(horses.length)[player],
    text: `到 ${horses[player][HOME]} 匹`,
  }),
  describeAction(before, player, action) {
    if (action.kind === 'throw') return { text: '擲骰子', sound: 'flip' };
    const { from, die } = action;
    const { horses } = before;
    const to = findTarget(horses, player, from, die)!;
    const rival = isShared(to)
      ? -1
      : horses.findIndex((places, other) => other !== player && places[to] > 0);
    if (rival >= 0) {
      return { text: `撞回${SIDE_NAMES[sidesOf(horses.length)[rival]]}馬`, sound: 'capture' };
    }
    if (to === HOME) return { text: '到終點', sound: 'move' };
    if (STATIONS.includes(to)) return { text: '進驛站', sound: 'move' };
    if (horses[player][to] > 0) return { text: '疊起來', sound: 'move' };
    return { text: `走 ${die} 步`, sound: 'move' };
  },

  Emblem,
  Board,
  rules,
};
export default game;
