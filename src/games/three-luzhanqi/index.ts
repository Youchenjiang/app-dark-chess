/**
 * 軍棋 for three: hidden armies, railways between all three sides, the last flag standing wins
 */

import { GameDefinition } from '../types';
import { Board } from './Board';
import { Emblem } from './Emblem';
import { PlayerDetail } from './PlayerDetail';
import { Rules } from './Rules';
import { chooseAction } from './computer';
import { ArmyAction, ArmyState, engine } from './engine';
import { describeAction, describePlayer } from './notes';

const armyChess: GameDefinition<ArmyState, ArmyAction> = {
  id: 'three-luzhanqi',
  name: '軍棋',
  playerCounts: [3],
  version: 1,
  hasSecrets: true,
  engine,
  chooseAction,
  describePlayer,
  describeAction,
  Emblem,
  Board,
  Rules,
  PlayerDetail,
};

export default armyChess;
