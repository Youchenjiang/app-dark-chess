/**
 * Reversi, for three and for two, for players from outside the app
 * Pure TypeScript - NO React dependencies
 */

import { chooseAction } from '../../games/three-reversi/computer';
import {
  EMPTY,
  ReversiAction,
  ReversiState,
  countStones,
  engine,
  getFlips,
  getGrid,
} from '../../games/three-reversi/engine';
import { SIDE_COLORS } from '../../games/three-reversi/sides';
import type { OpenPiece } from '../format';
import { COLOR_NAMES, OpenGame, drawGrid, gridMap } from '../openGame';

const PIECES: OpenPiece[] = SIDE_COLORS.map((color, owner) => ({ owner, color, kind: 'Stone' }));
const MAPS = [2, 3].map(players => {
  const { size } = getGrid(players);
  return gridMap(size, size, true);
});
const mapFor = (players: number) => MAPS[players - 2];

export const reversi: OpenGame<ReversiState, ReversiAction> = {
  id: 'three-reversi',
  name: '黑白棋',
  playerCounts: [3, 2],
  stateVersion: 1,
  canLookAhead: true,
  mostSteps: 200,
  start: engine.start,
  playersToAct: engine.playersToAct,
  legalActions: engine.legalActions,
  apply: engine.apply,
  result: engine.result,
  viewFor: engine.viewFor,
  chooseAction,

  map: mapFor,

  read: view => ({
    cells: view.stones.map(stone => (stone === EMPTY ? null : PIECES[stone])),
    countdown: null,
    sides: countStones(view).map((count, player) => ({
      color: SIDE_COLORS[player],
      isOut: false,
      score: count,
      pieces: count,
    })),
  }),

  describeMove({ playerCount, stones }, player, { cell }) {
    const turns = getFlips(getGrid(playerCount), stones, player, cell).length;
    return {
      text: `下 ${mapFor(playerCount).cells[cell].name}，翻 ${turns} 子`,
      place: cell,
      turns,
    };
  },
  describeEvent: (before, _after, player, action) => reversi.describeMove(before, player, action),

  draw: ({ playerCount, stones }) =>
    drawGrid(
      stones.map(stone => (stone === EMPTY ? '．' : COLOR_NAMES[SIDE_COLORS[stone]])),
      getGrid(playerCount).size,
      1
    ),

  fields: [
    '格子從左上角一排一排編號：編號 = 列 * 邊長 + 欄，邊長是 9（三人）或 8（兩人）。kind 都是 Stone。',
    'map.cells[i] 有 x（欄）、y（列）、near（周圍八格）。',
    '走法是 place（下在哪一格）和 turns（翻幾子）。',
    'sides[i].score 是現在的棋子數。',
  ],

  rules: players => [
    `${players === 3 ? '黑、綠、紅輪流下，棋盤 9x9' : '黑、綠輪流下，棋盤 8x8'}。`,
    '放一顆自己的棋，要和自己的另一顆棋夾住中間一整排別人的棋，橫、直、斜都可以，一次能夾好幾排。',
    '被夾住的全部變成你的顏色，夾住的一排可以混著不同人的棋。',
    '沒有地方能夾就跳過這一輪。自己的棋全被翻走時，可以放在任何棋的旁邊。',
    '大家都不能下就結束，棋最多的贏，一樣多和棋。',
  ],
};
