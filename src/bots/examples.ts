/**
 * Programs to start from. They play every game, and are shown to people as they stand here.
 * Pure TypeScript - NO React dependencies
 */

export interface Example {
  id: string;
  name: string;
  code: string;
}

export const EXAMPLES: Example[] = [
  {
    id: 'random',
    name: '隨便走',
    code: `// 從能走的裡面隨便挑一步
function play(turn) {
  const n = Math.floor(Math.random() * turn.moves.length);
  return turn.moves[n];
}
`,
  },
  {
    id: 'greedy',
    name: '愛吃子',
    code: `// 每個走法打個分數，挑最高分
function play(turn) {
  const score = move =>
    (move.takes ? 10 : 0) +   // 能吃就吃
    (move.turns || 0) +       // 黑白棋：翻越多越好
    (move.nearer || 0) +      // 跳棋：離目標越近越好
    Math.random();            // 一樣好就隨便挑
  return turn.moves.reduce((a, b) => (score(b) > score(a) ? b : a));
}
`,
  },
  {
    id: 'ahead',
    name: '多想一步',
    code: `// 先試走，看下一家最多能讓我虧多少
const WORTH = { King: 9, Rook: 9, Cannon: 7, Horse: 6, Minister: 4, Guard: 4, Pawn: 3 };
const worth = piece => (piece ? WORTH[piece.kind] || 5 : 0);

function gain(move) {
  return worth(move.takes) + (move.turns || 0) + (move.nearer || 0);
}

function play(turn) {
  let best = turn.moves[0];
  let bestScore = -Infinity;
  for (const move of turn.moves) {
    let score = gain(move) + Math.random();
    // 軍棋看不到別人的棋，蓋著的棋也不能先試，其他都可以
    if (turn.game !== 'three-luzhanqi' && move.flip === undefined) {
      const next = turn.after(move);
      if (next.result) score += next.result.winner === turn.you ? 1000 : -1000;
      const danger = next.moves.map(m =>
        m.takes && m.takes.owner === turn.you ? worth(m.takes) : (m.turns || 0) / 2
      );
      score -= Math.max(0, ...danger);
    }
    if (score > bestScore) [best, bestScore] = [move, score];
  }
  return best;
}
`,
  },
];
