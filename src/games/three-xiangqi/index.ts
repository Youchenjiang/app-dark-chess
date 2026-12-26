/**
 * Chinese chess for three sides, with the ordinary game for two
 */

import type { GameDefinition } from '../types';
import { Board } from './Board';
import { Emblem } from './Emblem';
import { rules } from './ruleCards';
import { chooseAction } from './computer';
import { XiangqiAction, XiangqiState, engine } from './engine';
import { describeAction, describePlayer } from './words';

const game: GameDefinition<XiangqiState, XiangqiAction> = {
  id: 'three-xiangqi',
  name: '象棋',
  playerCounts: [3, 2],
  version: 1,
  hasSecrets: false,
  engine,
  chooseAction,
  describePlayer,
  describeAction,
  Emblem,
  Board,
  rules,
};

export default game;
