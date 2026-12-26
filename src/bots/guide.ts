/**
 * The rules and the interface in words, for a person to hand to any AI
 * Pure TypeScript - NO React dependencies
 */

import type { OpenTurn } from './format';
import type { OpenGame } from './openGame';
import { Referee } from './referee';

/** What a program may think about one move before it has lost the game */
export const ANSWER_LIMIT_MS = 1000;

const bullets = (lines: string[]) => lines.map(line => `- ${line}`).join('\n');

/** Small seeded generator, so the example in the guide never changes */
function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

/** A turn from the middle of a game, with the long lists cut short */
function drawExample(game: OpenGame, players: number): string {
  const referee = new Referee(game, players, createRandom(3));
  let turn: OpenTurn;
  let isTelling: boolean;
  do {
    referee.playComputer(referee.toAct!, 'easy', 50);
    turn = referee.turnFor(referee.toAct!);
    // Somewhere in the middle, and with something to take in games where pieces are taken
    isTelling = !turn.sides.some(side => side.isOut) && turn.moves.some(move => move.takes);
  } while (referee.step < 24 || (referee.step < 60 && !isTelling));
  const cut = (list: unknown[] | undefined, shown: number, name: string) => {
    if (!list) return [];
    const lines = list.slice(0, shown).map(item => `    ${JSON.stringify(item)}`);
    if (list.length > shown) lines.push(`    …共 ${list.length} 個`);
    return [`  "${name}": [\n${lines.join(',\n')}\n  ]`];
  };
  const { cells, moves, last, sides, unseen, counts, attacks, ...rest } = turn;
  const plain = Object.entries(rest).map(([key, value]) => `  "${key}": ${JSON.stringify(value)}`);
  // Different kinds of moves say more than the first few
  const isNew = (move: (typeof moves)[number], i: number) =>
    moves.findIndex(m => Object.keys(m).join() === Object.keys(move).join()) === i;
  const kinds = [...moves.filter(isNew), ...moves.filter((m, i) => !isNew(m, i))];
  return `{\n${[
    ...plain,
    ...cut(cells, 6, 'cells'),
    ...cut(sides, 3, 'sides'),
    ...cut(kinds, 4, 'moves'),
    ...cut(last, 3, 'last'),
    ...cut(unseen, 2, 'unseen'),
    ...cut(counts, 3, 'counts'),
    ...cut(attacks, 2, 'attacks'),
  ].join(',\n')}\n}`;
}

/** The rules alone, for whoever plays without writing a program */
export const rulesOf = (game: OpenGame, players: number) =>
  bullets([
    ...game.rules(players),
    `輪流的順序是 ${Array.from({ length: players }, (_, i) => i).join('、')} 號，再回到 0 號。`,
    '輪到你時一定有得走，不必自己跳過。',
  ]);

export function guideFor(game: OpenGame, players: number): string {
  return `請用 JavaScript 寫一個會下「${game.name}」的程式，${players} 個人玩，另外${
    players === 3 ? '兩個' : '一個'
  }對手是遊戲裡的電腦，各打各的。目標是贏越多局越好，和棋不算贏。

只要給我一段程式碼，裡面有一個函式 play(turn)。輪到我時它會被呼叫，回傳 turn.moves 裡的一個走法（或它的編號 id）。

## 規則
${rulesOf(game, players)}

## turn 裡有什麼
${bullets([
  'you：我是幾號玩家，從 0 開始。players：幾個人玩。step：到現在總共走了幾步。',
  'cells：每一格上的棋，空格是 null，有棋是 { owner, color, kind }；owner 是幾號玩家的，color 是 red、green 或 black。',
  'moves：這一步所有能走的走法，每個都有 id 和 text（文字說明）。',
  'last：從我上一步之後，別人做了什麼。',
  'sides：每個玩家的 color、isOut（出局了沒）、score、pieces。',
  'countdown：倒數到 0 就結算（比分數或和棋，看規則），null 表示沒有這條規則。',
  'map：棋盤的樣子，map.cells[i] 說明第 i 格，整局不變。',
  ...game.fields,
])}

## 先試走
${
  game.canLookAhead
    ? bullets([
        'turn.after(move) 會回傳走了這一步之後的 turn，輪到下一家：you 是下一家的號碼，moves 是他能走的，還可以再接著 after。',
        '結束時 result 是 { winner, reason }，winner 是贏家的號碼，和棋是 null；還沒結束時 result 是 null。',
        '它不會改到真正的棋局。蓋著的棋不能試翻，對 flip 的走法用 after 會出錯。',
      ])
    : '- 這種棋看不到別人的棋，所以沒有試走的功能。'
}

## 限制
${bullets([
  `每一步最多想 ${ANSWER_LIMIT_MS / 1000} 秒，超過就輸掉那一局。建議用 Date.now() 自己算時間，0.05 秒內回答，因為要連打幾百局。`,
  '走了不能走的步、或程式出錯，也輸掉那一局。',
  '不能上網、不能用網頁的東西（document、window、localStorage），不能 import 套件。',
  '在函式外面宣告的變數整局都會留著，下一局從頭開始。',
])}

## turn 的例子
（清單太長，只列前幾個）
${drawExample(game, players)}

## 最短的程式
function play(turn) {
  return turn.moves[0];
}
`;
}
