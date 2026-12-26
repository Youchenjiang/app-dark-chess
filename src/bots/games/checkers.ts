/**
 * Chinese checkers, for three and for two, for players from outside the app
 * Pure TypeScript - NO React dependencies
 */

import { chooseAction } from '../../games/three-checkers/computer';
import {
  Move,
  State,
  countInGoal,
  countSteps,
  engine,
  sideOf,
  starOf,
} from '../../games/three-checkers/engine';
import { SIDE_COLORS } from '../../games/three-checkers/sides';
import { PlayerCount, SIZES, Size, getStar } from '../../games/three-checkers/star';
import type { OpenMap } from '../format';
import { COLOR_NAMES, OpenGame } from '../openGame';

/** Rows of the star from the top, each hole counted from the left: E5 */
const ROW_LETTERS = 'ABCDEFGHIJKLMNOPQRSTU';

const NAMES: Record<Size, string> = { small: '小', six: '小', standard: '標準', large: '大' };
const boards = SIZES.map(id => ({ id, name: `${NAMES[id]} ${getStar(id).piecesPerPlayer} 顆` }));

function createCheckers(size: Size): OpenGame<State, Move> {
  const star = getStar(size);
  const { holes: HOLES, middle, piecesPerPlayer, movesPerPlayer, distance } = star;
  const top = middle * 2;
  const rows = [...ROW_LETTERS]
    .map((_, row) => HOLES.filter(({ y }) => y + top === row))
    .filter(({ length }) => length > 0);
  const cells: OpenMap['cells'] = rows.flatMap((holes, row) =>
    holes.map((hole, i) => ({
      name: `${ROW_LETTERS[row]}${i + 1}`,
      x: hole.x + hole.y / 2 + middle * 1.5,
      y: row,
      near: star.neighbours[hole.index].filter((n): n is number => n !== null),
      // Steps between two holes: the largest difference of the three numbers
      cube: [hole.x, hole.y, hole.z],
    }))
  );
  const nameOf = (cell: number) => cells[cell].name;
  const createMap = (players: PlayerCount): OpenMap => ({
    cells,
    sides: star.sides[players].map(({ homeHoles, goalHoles, goalTip }) => ({
      home: [...homeHoles],
      goal: [...goalHoles],
      goalTip,
    })),
  });
  const maps = { 2: createMap(2), 3: createMap(3) };

  const describeMove = (view: State, player: number, { from, to }: Move) => {
    const { goalTip } = sideOf(view, player);
    const nearer = distance(from, goalTip) - distance(to, goalTip);
    const how = nearer > 0 ? `前進 ${nearer}` : nearer < 0 ? `後退 ${-nearer}` : '橫移';
    return { text: `${nameOf(from)} 到 ${nameOf(to)}，${how}`, from, to, nearer };
  };

  return {
    id: 'three-checkers',
    name: '跳棋',
    playerCounts: [3, 2],
    stateVersion: 1,
    boards,
    boardOf: state => starOf(state).size,
    onBoard: id => GAMES[id as Size],

    canLookAhead: true,
    mostSteps: 1000,
    start: (players, random) => engine.start(players, random, size),
    playersToAct: engine.playersToAct,
    legalActions: engine.legalActions,
    apply: engine.apply,
    result: engine.result,
    viewFor: engine.viewFor,
    chooseAction,

    map: players => maps[players as PlayerCount],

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
          pieces: piecesPerPlayer,
        })),
      };
    },

    describeMove,
    describeEvent: (before, _after, player, action) => describeMove(before, player, action),

    draw(view, player) {
      const colors = SIDE_COLORS[view.playerCount];
      const { goalHoles } = sideOf(view, player);
      const letters = rows.map((holes, row) => {
        const marks = holes.map(({ index }) => {
          const owner = view.pieces[index];
          if (owner !== null) return COLOR_NAMES[colors[owner]];
          return goalHoles.includes(index) ? '◎' : '．';
        });
        const indent = ' '.repeat(Math.round(cells[holes[0].index].x * 2));
        return `${ROW_LETTERS[row]} ${indent}${marks.join('')}`;
      });
      return [...letters, '（每排從左邊數起，◎ 是你還空著的目標）'].join('\n');
    },

    fields: [
      `棋盤是六角星，${HOLES.length} 格，編號 0 到 ${HOLES.length - 1}，從最上面一排往下、每排從左到右。kind 都是 Marble。`,
      '棋盤有四種大小，格數和顆數不同，要照 map 算，不要寫死。',
      'map.cells[i] 有 near（旁邊的格子）和 cube（[x, y, z]）；兩格的距離是三個數字的差裡最大的那個。',
      'map.sides[你] 有 home（出發的格子）、goal（目標的格子）、goalTip（目標最尖端那格）。',
      '走法有 from、to，和 nearer：離目標尖端近了幾步，負數是變遠。',
      'sides[i].score 是到家顆數乘 1000，再扣掉所有棋離目標尖端的總步數。',
    ],

    rules: players => [
      `每人 ${piecesPerPlayer} 顆，先全部走到對面的角就贏。目標的格子在 map.sides[你].goal。`,
      '每次走一顆：走到旁邊的空格，或跳過旁邊的一顆棋（誰的都可以）落在正後方的空格。',
      '跳完還能跳就可以一直跳，一次走完；moves 已經把所有能停的地方列出來。沒有吃子。',
      '到了目標的棋不能再出來。別人的角可以跳過，不能停。',
      // Where somebody else starts in a goal, they might never leave it
      ...(players === 2 || size === 'small'
        ? ['對手賴著不走時，目標填滿、你的棋過半也算到家。']
        : []),
      `每人 ${movesPerPlayer} 步還沒分出勝負，比到家的棋，再比誰離得近。`,
    ],
  };
}

const GAMES = Object.fromEntries(SIZES.map(size => [size, createCheckers(size)])) as Record<
  Size,
  OpenGame<State, Move>
>;

/** On the usual board */
export const checkers = GAMES[SIZES[0]];
