/**
 * 跳棋 - Chinese checkers for three, or for two
 */

import type { GameDefinition } from '../types';
import { Board } from './Board';
import { chooseAction } from './computer';
import { Emblem } from './Emblem';
import { Move, State, countInGoal, engine, findPathOf, sideOf } from './engine';
import { rules } from './ruleCards';
import { SIDE_COLORS } from './sides';
import { HOLES, distance } from './star';

const game: GameDefinition<State, Move> = {
  id: 'three-checkers',
  name: '跳棋',
  playerCounts: [3, 2],
  version: 1,
  hasSecrets: false,

  engine,
  chooseAction,

  describePlayer: (state, player) => ({
    color: SIDE_COLORS[state.playerCount][player],
    text: `到家 ${countInGoal(state, player)}`,
  }),
  describeAction: (before, player, action) => ({
    text: describeMove(before, player, action),
    sound: 'move',
  }),

  Emblem,
  Board,
  rules,
};
export default game;

function describeMove(before: State, player: number, { from, to }: Move): string {
  const { goal } = sideOf(before, player);
  if (HOLES[to].corner === goal && HOLES[from].corner !== goal) return '一顆到家';
  if (distance(from, to) === 1) return '走一步';
  const pieces = [...before.pieces];
  pieces[from] = null;
  pieces[to] = player;
  const jumps = findPathOf({ ...before, pieces }, { from, to }).length - 1;
  return jumps === 1 ? '跳一下' : `連跳 ${jumps}`;
}
