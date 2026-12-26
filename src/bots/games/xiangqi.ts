/**
 * Chinese chess, for three and for two, for players from outside the app
 * Pure TypeScript - NO React dependencies
 */

import { chooseAction } from '../../games/three-xiangqi/computer';
import {
  EMPTY,
  QUIET_LIMIT,
  XiangqiAction,
  XiangqiState,
  engine,
  homeOf,
  kindOf,
  ownerOf,
  reachOf,
} from '../../games/three-xiangqi/engine';
import {
  FILES,
  ROWS,
  SIDE_POINTS,
  across,
  getGeometry,
  isPalace,
  toIndex,
  toPoint,
} from '../../games/three-xiangqi/geometry';
import { SIDE_COLORS, glyphOf } from '../../games/three-xiangqi/words';
import type { OpenMap, OpenPiece } from '../format';
import { COLOR_NAMES, OpenGame } from '../openGame';

const KIND_WORDS = ['General', 'Guard', 'Elephant', 'Horse', 'Chariot', 'Cannon', 'Soldier'];
const FILE_LETTERS = 'abcdefghi';

/** Side, file from that side's own left, and row from its back: 0e1 is where its general begins */
const nameAt = (point: number) => {
  const { side, row, file } = toPoint(point);
  return `${side}${FILE_LETTERS[file]}${row + 1}`;
};

/** Two sides face each other; three stand around a triangle of river */
function drawnAt(sides: number, point: number): { x: number; y: number } {
  const { side, row, file } = toPoint(point);
  const turn = (-side * 2 * Math.PI) / sides;
  const over = file - (FILES - 1) / 2;
  const out = ROWS - 1 - row + (sides === 2 ? 0.5 : 2.8);
  const round = (value: number) => Math.round(value * 100) / 100;
  return {
    x: round(over * Math.cos(turn) - out * Math.sin(turn)),
    y: round(over * Math.sin(turn) + out * Math.cos(turn)),
  };
}

function createMap(sides: number): OpenMap {
  const { rays } = getGeometry(sides);
  return {
    cells: Array.from({ length: sides * SIDE_POINTS }, (_, point) => {
      const { side, row, file } = toPoint(point);
      const near = [
        ...(row > 0 ? [toIndex(side, row - 1, file)] : []),
        ...(file > 0 ? [toIndex(side, row, file - 1)] : []),
        ...(file < FILES - 1 ? [toIndex(side, row, file + 1)] : []),
        ...(row < ROWS - 1 ? [toIndex(side, row + 1, file)] : across(sides, side, file)),
      ];
      return {
        name: nameAt(point),
        ...drawnAt(sides, point),
        near,
        lines: rays[point].map(({ points }) => points),
        side,
        row,
        file,
        isPalace: isPalace(point),
      };
    }),
  };
}
const MAPS = [2, 3].map(createMap);

const show = (cell: number): OpenPiece => ({
  owner: ownerOf(cell),
  color: SIDE_COLORS[ownerOf(cell)],
  kind: KIND_WORDS[kindOf(cell)],
  home: homeOf(cell),
});
const write = (cell: number) => COLOR_NAMES[SIDE_COLORS[ownerOf(cell)]] + glyphOf(cell);

export const xiangqi: OpenGame<XiangqiState, XiangqiAction> = {
  id: 'three-xiangqi',
  name: '象棋',
  playerCounts: [3, 2],
  stateVersion: 1,
  canLookAhead: true,
  mostSteps: 3000,
  start: engine.start,
  playersToAct: engine.playersToAct,
  legalActions: engine.legalActions,
  apply: engine.apply,
  result: engine.result,
  viewFor: engine.viewFor,
  chooseAction,

  map: players => MAPS[players - 2],

  read: view => ({
    cells: view.board.map(cell => (cell === EMPTY ? null : show(cell))),
    countdown: QUIET_LIMIT - view.quiet,
    sides: view.out.map((isOut, side) => {
      const pieces = view.board.filter(cell => cell !== EMPTY && ownerOf(cell) === side).length;
      return { color: SIDE_COLORS[side], isOut, score: pieces, pieces };
    }),
  }),

  describeMove({ board }, _player, { from, to }) {
    const text = `${write(board[from])} ${nameAt(from)} 到 ${nameAt(to)}`;
    if (board[to] === EMPTY) return { text, from, to };
    return { text: `${text}，吃${write(board[to])}`, from, to, takes: show(board[to]) };
  },

  describeEvent(before, after, player, action) {
    const event = xiangqi.describeMove(before, player, action);
    if (after.fallen.length === 0) return event;
    const isOver = after.result !== null;
    const heirs = after.fallen.map(({ side, heir }) => `${side} 號的棋歸 ${heir} 號`).join('、');
    return {
      ...event,
      text: isOver ? event.text : `${event.text}，${heirs}`,
      out: after.fallen.map(({ side }) => side),
    };
  },

  threats: ({ sides, board }) =>
    board.flatMap((cell, from) =>
      cell === EMPTY
        ? []
        : reachOf(getGeometry(sides), board, from).flatMap(to =>
            board[to] === EMPTY ? [] : [{ from, to }]
          )
    ),

  draw({ sides, board, out }, player) {
    const grounds = Array.from({ length: sides }, (_, i) => (player + i) % sides).map(side => {
      const rows = Array.from({ length: ROWS }, (__, i) => ROWS - 1 - i).map(row => {
        const cells = Array.from({ length: FILES }, (___, file) => {
          const cell = board[toIndex(side, row, file)];
          return cell === EMPTY ? '．．' : write(cell);
        });
        return `${row + 1} ${cells.join(' ')}`;
      });
      const whose = side === player ? '你' : `玩家 ${side}`;
      const state = out[side] ? '，已出局' : '';
      return [
        `${whose}的地盤（${COLOR_NAMES[SIDE_COLORS[side]]}${state}），格名開頭是 ${side}，第 5 排在河邊`,
        '   ａ　 ｂ　 ｃ　 ｄ　 ｅ　 ｆ　 ｇ　 ｈ　 ｉ',
        ...rows,
      ].join('\n');
    });
    return grounds.join('\n');
  },

  fields: [
    `每方一塊地盤，${SIDE_POINTS} 格：編號 = 玩家 * ${SIDE_POINTS} + 排 * ${FILES} + 路。排 0 是自己的底線，排 4 在河邊；路 0 到 8 是從那一方的左邊數起。`,
    'map.cells[i] 有 near（一步遠的格子）、lines（從這格出發的每條直線，由近到遠）、side、row、file、isPalace（九宮）。',
    'kind 是 General 帥將、Guard 士、Elephant 象、Horse 馬、Chariot 車、Cannon 炮、Soldier 兵；home 是它原本屬於哪一方，兵用它決定往哪邊走。',
    '走法有 from、to；吃子時 takes 是被吃的棋。moves 只列出不會讓自己被將軍的走法。',
    'sides[i].score 是還剩幾顆棋，不會用來算輸贏。',
  ],

  rules: players => [
    ...(players === 3
      ? [
          '紅、黑、綠三方，各有一塊地盤，中間是河。左邊四路過河通到左邊鄰居，右邊四路通到右邊鄰居，中間那一路兩邊都通。',
          '輪到你時，被將死或沒有合法的走法就出局。將不會真的被吃掉；出局的人剩下的棋，全部歸將死他的那一方。最後留下的贏。',
        ]
      : ['就是一般象棋。輪到你時，被將死或沒有合法的走法就輸。']),
    '車直線走不限距離。炮走法跟車一樣，吃子時中間要剛好隔一顆棋。馬走日字，會被拐馬腳。',
    '象走田字，會被塞象眼，不能過河。士斜走一格、將直走一格，都不能出九宮。',
    '兵沒過河只能往前一格；過河後可以往前或往左右一格，不能後退。',
    '兩個將不能在同一直線上直接對看。',
    `連續 ${QUIET_LIMIT} 步沒人吃子，或同樣的局面出現第三次，就和棋。`,
  ],
};
