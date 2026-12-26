/**
 * Chinese checkers, for three and for two, for players from outside the app
 * Pure TypeScript - NO React dependencies
 */

import { chooseAction } from '../../games/three-checkers/computer';
import { Move, State, countInGoal, countSteps, engine } from '../../games/three-checkers/engine';
import { SIDE_COLORS } from '../../games/three-checkers/sides';
import {
  HOLES,
  NEIGHBOURS,
  PIECES_PER_PLAYER,
  PlayerCount,
  SIDES,
  distance,
} from '../../games/three-checkers/star';
import type { OpenMap } from '../format';
import { COLOR_NAMES, OpenGame } from '../openGame';

/** Rows of the star from the top, A to Q, each hole counted from the left: E5 */
const ROW_LETTERS = 'ABCDEFGHIJKLMNOPQ';
const ROWS = [...ROW_LETTERS].map((_, row) => HOLES.filter(({ y }) => y + 8 === row));

const CELLS: OpenMap['cells'] = ROWS.flatMap((holes, row) =>
  holes.map((hole, i) => ({
    name: `${ROW_LETTERS[row]}${i + 1}`,
    x: hole.x + hole.y / 2 + 6,
    y: row,
    near: NEIGHBOURS[hole.index].filter((n): n is number => n !== null),
    // Steps between two holes: the largest difference of the three numbers
    cube: [hole.x, hole.y, hole.z],
  }))
);
const nameOf = (cell: number) => CELLS[cell].name;

const MAPS = ([2, 3] as PlayerCount[]).map(
  (players): OpenMap => ({
    cells: CELLS,
    sides: SIDES[players].map(({ homeHoles, goalHoles, goalTip }) => ({
      home: [...homeHoles],
      goal: [...goalHoles],
      goalTip,
    })),
  })
);

export const checkers: OpenGame<State, Move> = {
  id: 'three-checkers',
  name: '跳棋',
  playerCounts: [3, 2],
  stateVersion: 1,
  canLookAhead: true,
  mostSteps: 1000,
  start: engine.start,
  playersToAct: engine.playersToAct,
  legalActions: engine.legalActions,
  apply: engine.apply,
  result: engine.result,
  viewFor: engine.viewFor,
  chooseAction,

  map: players => MAPS[players - 2],

  read(view) {
    const colors = SIDE_COLORS[view.playerCount];
    return {
      cells: view.pieces.map(owner =>
        owner === null ? null : { owner, color: colors[owner], kind: 'Marble' }
      ),
      countdown: view.movesLeft,
      sides: colors.map((color, player) => ({
        color,
        isOut: false,
        // Pieces home come first, then the steps all pieces still have to go
        score: countInGoal(view, player) * 1000 - countSteps(view, player),
        pieces: PIECES_PER_PLAYER,
      })),
    };
  },

  describeMove(view, player, { from, to }) {
    const { goalTip } = SIDES[view.playerCount][player];
    const nearer = distance(from, goalTip) - distance(to, goalTip);
    const how = nearer > 0 ? `前進 ${nearer}` : nearer < 0 ? `後退 ${-nearer}` : '橫移';
    return { text: `${nameOf(from)} 到 ${nameOf(to)}，${how}`, from, to, nearer };
  },
  describeEvent: (before, _after, player, action) => checkers.describeMove(before, player, action),

  draw(view, player) {
    const colors = SIDE_COLORS[view.playerCount];
    const { goalHoles } = SIDES[view.playerCount][player];
    const letters = ROWS.map((holes, row) => {
      const marks = holes.map(({ index }) => {
        const owner = view.pieces[index];
        if (owner !== null) return COLOR_NAMES[colors[owner]];
        return goalHoles.includes(index) ? '◎' : '．';
      });
      const indent = ' '.repeat(Math.round(CELLS[holes[0].index].x * 2));
      return `${ROW_LETTERS[row]} ${indent}${marks.join('')}`;
    });
    return [...letters, '（每排從左邊數起，◎ 是你還空著的目標）'].join('\n');
  },

  fields: [
    '棋盤是六角星，121 格，編號 0 到 120，從最上面一排往下、每排從左到右。kind 都是 Marble。',
    'map.cells[i] 有 near（旁邊的格子）和 cube（[x, y, z]）；兩格的距離是三個數字的差裡最大的那個。',
    'map.sides[你] 有 home（出發的角）、goal（目標的角）、goalTip（目標最尖端那格）。',
    '走法有 from、to，和 nearer：離目標尖端近了幾步，負數是變遠。',
    'sides[i].score 是到家顆數乘 1000，再扣掉所有棋離目標尖端的總步數。',
  ],

  rules: players => [
    '每人十顆，先全部走到對面的角就贏。目標的格子在 map.sides[你].goal。',
    '每次走一顆：走到旁邊的空格，或跳過旁邊的一顆棋（誰的都可以）落在正後方的空格。',
    '跳完還能跳就可以一直跳，一次走完；moves 已經把所有能停的地方列出來。沒有吃子。',
    '到了目標的棋不能再出來。別人的角可以跳過，不能停。',
    ...(players === 2 ? ['對手賴著不走時，目標填滿、你的棋過半也算到家。'] : []),
    '每人 100 步還沒分出勝負，比到家的棋，再比誰離得近。',
  ],
};
