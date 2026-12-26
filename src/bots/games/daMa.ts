/**
 * 打馬, the race with three dice, for players from outside the app
 * Pure TypeScript - NO React dependencies
 */

import { chooseAction } from '../../games/da-ma/computer';
import {
  Action,
  HORSES,
  State,
  TURNS_PER_PLAYER,
  WALL,
  engine,
  findTarget,
} from '../../games/da-ma/engine';
import { COLUMNS, HOME, ROWS, SPOTS, START, STATIONS, isShared } from '../../games/da-ma/path';
import { sidesOf } from '../../games/da-ma/sides';
import type { OpenMap, OpenPiece } from '../format';
import { COLOR_NAMES, OpenGame } from '../openGame';

const nameAt = (place: number) =>
  place === START ? '起點' : place === HOME ? '終點' : `第 ${place} 格`;

const MAP: OpenMap = {
  cells: Array.from({ length: HOME + 1 }, (_, place) => {
    const middle = { column: (COLUMNS - 1) / 2, row: (ROWS - 1) / 2 };
    const { column, row } = place === HOME ? middle : SPOTS[place];
    return {
      name: nameAt(place),
      x: column,
      y: row,
      near: place === HOME ? [] : [place + 1],
      isStation: STATIONS.includes(place),
    };
  }),
};

const horsesOf = ({ horses }: State, player: number, count: number): OpenPiece => ({
  owner: player,
  color: sidesOf(horses.length)[player],
  kind: 'Horse',
  count,
});
const colorOf = ({ horses }: State, player: number) => COLOR_NAMES[sidesOf(horses.length)[player]];

export const daMa: OpenGame<State, Action> = {
  id: 'da-ma',
  name: '打馬',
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

  // There is nothing to decide about throwing the dice
  automatic: state => (state.left.length === 0 ? { kind: 'throw' } : null),

  map: () => MAP,

  read: view => ({
    cells: MAP.cells.map((_, place) => {
      const here = view.horses.flatMap((places, player) => (places[place] > 0 ? [player] : []));
      if (here.length === 0) return null;
      if (here.length === 1) return horsesOf(view, here[0], view.horses[here[0]][place]);
      const count = here.reduce((sum, player) => sum + view.horses[player][place], 0);
      return { owner: null, color: null, kind: 'Horse', count };
    }),
    counts: view.horses.map(places => [...places]),
    dice: view.left,
    countdown: view.turnsLeft,
    sides: view.horses.map((places, player) => ({
      color: sidesOf(view.horses.length)[player],
      isOut: false,
      // Horses at home come first, then the steps of all of them
      score: places[HOME] * 1000 + places.reduce((sum, n, place) => sum + n * place, 0),
      pieces: HORSES,
    })),
  }),

  describeMove(view, player, action) {
    if (action.kind === 'throw') return { text: '擲骰子', throw: true };
    const { from, die } = action;
    const to = findTarget(view.horses, player, from, die)!;
    const text = `用 ${die}：${nameAt(from)}到${nameAt(to)}`;
    const move = { from, to, die, nearer: to - from };
    const rival = isShared(to)
      ? -1
      : view.horses.findIndex((places, other) => other !== player && places[to] > 0);
    if (rival >= 0) {
      const takes = horsesOf(view, rival, view.horses[rival][to]);
      return { text: `${text}，撞回${colorOf(view, rival)}馬`, ...move, takes };
    }
    if (STATIONS.includes(to)) return { text: `${text}，進驛站`, ...move };
    const isWall = to !== HOME && view.horses[player][to] >= WALL - 1;
    return { text: isWall ? `${text}，疊起來` : text, ...move };
  },

  describeEvent(before, after, player, action) {
    if (action.kind === 'move') return daMa.describeMove(before, player, action);
    const { dice } = after.lastThrow!;
    return { text: `擲出 ${dice.join('、')}`, dice };
  },

  threats: ({ horses }) =>
    horses.flatMap((places, player) =>
      places.flatMap((count, from) => {
        if (count === 0) return [];
        const reached = [1, 2, 3, 4, 5, 6].map(die => findTarget(horses, player, from, die));
        return reached.flatMap(to =>
          to !== null &&
          !isShared(to) &&
          horses.some((others, other) => other !== player && others[to] > 0)
            ? [{ from, to }]
            : []
        );
      })
    ),

  draw(view, player) {
    const lines = MAP.cells.flatMap(({ name }, place) => {
      const here = view.horses.flatMap((places, owner) =>
        places[place] > 0 ? [`${colorOf(view, owner)} ${places[place]} 匹`] : []
      );
      const station = STATIONS.includes(place) ? '（驛站）' : '';
      return here.length > 0 ? [`${name}${station}：${here.join('、')}`] : [];
    });
    if (view.turn === player && view.left.length > 0) {
      lines.push(`你還能用的骰子：${view.left.join('、')}`);
    }
    return lines.join('\n');
  },

  fields: [
    `一條路，格子就是第幾步：${START} 是起點，1 到 ${HOME - 1} 是路，${HOME} 是終點。一格可以有好幾匹馬。`,
    'cells[i] 的 count 是那格有幾匹；驛站、起點和終點可能混著不同人的馬，那時 owner 是 null。',
    'counts[玩家][格子] 是每個人在每一格有幾匹馬，最完整。',
    'map.cells[i].isStation 是驛站。dice 是這次還沒用掉的骰子，擲骰子會自動擲好。',
    '走法有 from、to、die（用哪一顆骰子）；撞人時 takes 是被撞的馬；nearer 是前進幾步。',
    'sides[i].score 是到終點的馬數乘 1000，再加上所有馬走的總步數。',
    'after 之後如果輪到要擲骰子，moves 會只有一個 { throw: true }，不能再往下試。',
  ],

  rules: players => [
    `每人 ${HORSES} 匹馬從起點出發，先全部到終點就贏。到終點不用剛好，超過也算到。`,
    '每次擲三顆骰子，一顆走一匹，同一匹可以連走好幾顆。走得動就一定要走，走不動的骰子作廢。',
    '走到別人落單的馬那格，就把牠撞回起點，而且用完骰子後可以再擲一次。',
    `自己兩匹以上疊在同一格就安全：別人撞不到，也不能停在那格或越過去。`,
    `第 ${STATIONS.join('、')} 格是驛站，誰都不會被撞，也不擋路。`,
    '三顆骰子一樣也可以再擲一次。',
    `${players === 3 ? '三' : '兩'}人各 ${TURNS_PER_PLAYER} 輪後還沒分出勝負，比到終點的馬，再比走得遠。countdown 是所有人合計還剩幾輪。`,
  ],
};
