/**
 * Army chess, for players from outside the app
 * Pure TypeScript - NO React dependencies
 */

import type { SideColor } from '../../games/types';
import { chooseAction } from '../../games/three-luzhanqi/computer';
import {
  ArmyAction,
  ArmyState,
  NOBODY,
  QUIET_LIMIT,
  engine,
  homeOf,
  kindOf,
  sideOf,
} from '../../games/three-luzhanqi/engine';
import {
  CENTRE,
  COLS,
  GROUND,
  NODES,
  RAIL_RUNS,
  ROAD_STEPS,
  ROWS,
  SIDES,
  SLOT_SPOTS,
  isBase,
  isCamp,
  placeOf,
} from '../../games/three-luzhanqi/map';
import {
  KINDS,
  KIND_COUNTS,
  KIND_NAMES,
  UNKNOWN,
  isLayoutLegal,
} from '../../games/three-luzhanqi/pieces';
import type { OpenMap, OpenPiece } from '../format';
import { COLOR_NAMES, OpenGame } from '../openGame';

/** The same as on the board; that file draws, so it cannot be used here */
const SIDE_COLORS: SideColor[] = ['green', 'red', 'black'];
const COL_LETTERS = 'abcde';

/** Player, column and row, as that player sees them: 0a1 is player 0's front left */
const nameAt = (cell: number) => {
  const { side, row, col } = placeOf(cell);
  return cell >= CENTRE ? `m${side}` : `${side}${COL_LETTERS[col]}${row + 1}`;
};

/** Each ground lies outside its side of a triangle in the middle */
function drawnAt(cell: number): { x: number; y: number } {
  const { side, row, col } = placeOf(cell);
  const turn = (side * 2 * Math.PI) / SIDES;
  const across = col - (COLS - 1) / 2;
  const out = row + 2.6;
  const [x, y] = [
    across * Math.cos(turn) - out * Math.sin(turn),
    across * Math.sin(turn) + out * Math.cos(turn),
  ];
  return { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 };
}

const MAP: OpenMap = {
  cells: Array.from({ length: NODES }, (_, cell) => {
    const { side, row, col } = placeOf(cell);
    return {
      name: nameAt(cell),
      ...drawnAt(cell),
      near: ROAD_STEPS[cell],
      // Railways: every way out, nearest cell first
      rails: RAIL_RUNS[cell],
      side,
      row,
      col,
      isCamp: isCamp(cell),
      isBase: isBase(cell),
    };
  }),
  sides: Array.from({ length: SIDES }, (_, side) => ({
    // Where the 25 letters of a layout go, in this order
    layout: SLOT_SPOTS.map(spot => side * GROUND + spot),
  })),
};

const show = (view: ArmyState, piece: number): OpenPiece => ({
  owner: sideOf(piece),
  color: SIDE_COLORS[sideOf(piece)],
  kind: kindOf(view, piece),
  home: homeOf(piece),
});

const write = (view: ArmyState, piece: number) => {
  const kind = kindOf(view, piece);
  return `${COLOR_NAMES[SIDE_COLORS[sideOf(piece)]]}${KIND_NAMES[kind] ?? '？'}`;
};

const LEFT_WORDS = { attacker: '攻方留下', defender: '守方留下', none: '同歸於盡' };

export const armyChess: OpenGame<ArmyState, ArmyAction> = {
  id: 'three-luzhanqi',
  name: '軍棋',
  playerCounts: [3],
  stateVersion: 1,
  // What an attack leads to hangs on pieces nobody can see
  canLookAhead: false,
  mostSteps: 5000,
  start: engine.start,
  playersToAct: engine.playersToAct,
  legalActions: engine.legalActions,
  apply: engine.apply,
  result: engine.result,
  viewFor: engine.viewFor,
  chooseAction,

  map: () => MAP,

  read: view => ({
    cells: view.board.map(piece => (piece === NOBODY ? null : show(view, piece))),
    countdown: QUIET_LIMIT - view.quiet,
    attacks: view.clashes.map(([attacker, defender, left]) => ({
      attacker: homeOf(attacker),
      defender: homeOf(defender),
      left,
    })),
    sides: SIDE_COLORS.map((color, side) => ({
      color,
      isOut: view.out[side],
      score: view.taken[side],
      pieces: view.board.filter(piece => piece !== NOBODY && sideOf(piece) === side).length,
    })),
  }),

  describeMove(view, _player, action) {
    if (action.type === 'setup') return { text: `擺成 ${action.layout}`, layout: action.layout };
    const { from, to } = action;
    const text = `${write(view, view.board[from])} ${nameAt(from)} 到 ${nameAt(to)}`;
    const target = view.board[to];
    if (target === NOBODY) return { text, from, to };
    return { text: `${text}，打${write(view, target)}`, from, to, takes: show(view, target) };
  },

  describeEvent(before, after, player, action) {
    // How somebody set up is nobody else's business
    if (action.type === 'setup') return { text: '擺好了' };
    const { met, fell } = after.last!;
    const event = {
      ...armyChess.describeMove(before, player, action),
      ...(fell.length > 0 && { out: fell }),
    };
    if (!met) return event;
    return { ...event, text: `${event.text}，${LEFT_WORDS[met.outcome]}`, left: met.outcome };
  },

  readAnswer: ({ layout }) =>
    typeof layout === 'string' && isLayoutLegal(layout) ? { type: 'setup', layout } : null,

  draw(view, player) {
    const mark = (cell: number) => {
      const piece = view.board[cell];
      if (piece !== NOBODY) {
        const kind = kindOf(view, piece);
        return `${COLOR_NAMES[SIDE_COLORS[sideOf(piece)]]}${kind === UNKNOWN ? '?' : kind}`;
      }
      return isCamp(cell) ? '()' : isBase(cell) ? '[]' : ' .';
    };
    const pad = (text: string) => (/[^\x20-\x7e]/.test(text) ? text : `${text} `);
    const grounds = Array.from({ length: SIDES }, (_, i) => (player + i) % SIDES).map(side => {
      const rows = Array.from({ length: ROWS }, (__, row) =>
        [
          `${row + 1} `,
          ...Array.from({ length: COLS }, (___, col) =>
            pad(mark(side * GROUND + row * COLS + col))
          ),
        ].join(' ')
      );
      const whose = side === player ? '你' : `玩家 ${side}`;
      const state = view.out[side] ? '，已出局' : '';
      return [
        `${whose}（${COLOR_NAMES[SIDE_COLORS[side]]}${state}），第 1 排在前線，格名開頭是 ${side}`,
        '   a   b   c   d   e',
        ...rows,
      ].join('\n');
    });
    const centre = Array.from({ length: SIDES }, (_, i) => `m${i}:${mark(CENTRE + i).trim()}`);
    return [...grounds, `中間三個路口 ${centre.join('  ')}`].join('\n');
  },

  fields: [
    `每方 ${GROUND} 格，編號 = 玩家 * ${GROUND} + 排 * ${COLS} + 欄，排 0 在前線；${CENTRE} 到 ${NODES - 1} 是中間的路口。`,
    'map.cells[i] 有 near（走一步能到的格子）、rails（鐵路的每個方向，由近到遠）、isCamp、isBase。',
    'kind 是棋子代號，別人的棋是 ?；home 是它一開始擺的格子，整局不變，可以用來記住它。',
    '走法有 from、to；打人時 takes 是被打的棋。開局的走法是 layout。',
    'attacks 是每一次交戰：attacker、defender（用 home 認棋）和 left（attacker、defender 或 none，誰留下）。',
    'sides[i].score 是吃了幾顆，pieces 是還剩幾顆。',
  ],

  rules: () => [
    '三方各 25 顆棋，你看不到別人的棋是什麼（kind 是 ?）。奪下別人的軍旗，那一方就出局，最後留下的贏。',
    `代號從大到小：${[...KINDS].map((kind, i) => `${kind}=${KIND_NAMES[kind]}x${KIND_COUNTS[i]}`).join('、')}。`,
    '1 到 9 是大吃小，一樣大就同歸於盡。B 炸彈碰到誰都同歸於盡。M 地雷和 F 軍旗不會動。',
    '只有 9 工兵能挖掉地雷，別的棋撞上地雷就沒了（炸彈會同歸於盡）。',
    '每一步走一顆：走 near 的一格，或沿著鐵路 rails 直走不限步，不能越過棋子。工兵在鐵路上可以轉彎。',
    '行營 isCamp：在裡面的棋不能被打。大本營 isBase：進去就不能再走。',
    '打完只看得到誰留下，看不到是什麼棋。attacks 記著每一次交戰，用棋子一開始擺的格子 home 來認。',
    '司令陣亡後，那一方的軍旗會亮出來。',
    '開局先擺棋：從 moves 選一種，或回答 {"layout":"25 個代號"} 自己擺，順序見 map.sides[你].layout。',
    '擺棋限制：軍旗在大本營，地雷在最後兩排，炸彈不能在第一排。',
    `連續 ${QUIET_LIMIT} 步沒人交戰就結束，吃最多的贏，一樣多和棋。沒有棋能走也出局。`,
  ],
};
