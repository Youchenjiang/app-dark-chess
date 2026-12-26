/** Reversi for three colours, or the usual two */

import type { GameDefinition } from '../types';
import { Board } from './Board';
import { chooseAction } from './computer';
import { Emblem } from './Emblem';
import { ReversiAction, ReversiState, countStones, engine } from './engine';
import { rules } from './ruleCards';
import { SIDE_COLORS } from './sides';

const game: GameDefinition<ReversiState, ReversiAction> = {
  id: 'three-reversi',
  name: '黑白棋',
  playerCounts: [3, 2],
  version: 1,
  hasSecrets: false,
  engine,
  chooseAction,
  describePlayer: (state, player) => ({
    color: SIDE_COLORS[player],
    text: `${countStones(state)[player]} 子`,
  }),
  describeAction(before, player, action) {
    const count = engine.apply(before, player, action).last!.flipped.length;
    return count > 0
      ? { text: `翻${count}子`, sound: 'capture' }
      : { text: '放一子', sound: 'move' };
  },
  Emblem,
  Board,
  rules,
};

export default game;
