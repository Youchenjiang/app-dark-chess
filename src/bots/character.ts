/**
 * A computer with a character of its own: a few habits, each from 0 to 10, and no programming
 * Pure TypeScript - NO React dependencies
 */

import type { OpenMap, OpenMove, OpenPiece, OpenTurn } from './format';
import type { OpenGame } from './openGame';
import { createLookingTurn } from './referee';

export type Trait = 'greed' | 'care' | 'chase' | 'curious' | 'rush' | 'together';
export type Character = Partial<Record<Trait, number>>;

export const MOST = 10;
/** Where every slider begins */
export const USUAL = 5;

/** Where a habit goes by another name */
const OTHER_NAMES: Record<string, Partial<Record<Trait, string>>> = {
  'da-ma': { greed: '愛撞人' },
  'three-reversi': { greed: '愛翻多' },
};
export const nameTrait = (gameId: string, trait: Trait): string =>
  OTHER_NAMES[gameId]?.[trait] ?? TRAIT_NAMES[trait];

export const TRAIT_NAMES: Record<Trait, string> = {
  greed: '愛吃子',
  care: '愛防守',
  chase: '專打領先',
  curious: '愛翻棋',
  rush: '往前衝',
  together: '不丟下隊友',
};

/** The habits that make a difference in a game, most telling first */
const TRAITS: Record<string, Trait[]> = {
  'three-kingdoms': ['greed', 'care', 'chase', 'curious'],
  classic: ['greed', 'care', 'curious'],
  'three-checkers': ['rush', 'together'],
  'three-reversi': ['greed', 'care'],
  'three-luzhanqi': ['greed', 'chase'],
  'da-ma': ['greed', 'care', 'rush'],
  'three-xiangqi': ['greed', 'care', 'chase'],
};
export const traitsOf = (gameId: string): Trait[] => TRAITS[gameId] ?? ['greed', 'care'];

const WORTH: Record<string, Record<string, number>> = {
  'three-kingdoms': { King: 9, Rook: 9, Cannon: 7, Horse: 6, Minister: 4, Guard: 4, Pawn: 3 },
  'three-xiangqi': { Chariot: 9, Cannon: 5, Horse: 4, Elephant: 2, Guard: 2, Soldier: 1.5 },
  classic: { King: 12, Guard: 9, Minister: 6, Rook: 4, Horse: 3, Cannon: 6, Pawn: 2 },
};
const worthOf = (game: string, piece: OpenPiece | undefined) =>
  piece ? (WORTH[game]?.[piece.kind] ?? 5) : 0;

/** The rival with the most of what is counted at the end, unless several share first place */
function findLeader({ sides, you }: OpenTurn): number | null {
  const rivals = sides
    .map(({ score, pieces, isOut }, player) => ({ player, isOut, value: score * 100 + pieces }))
    .filter(({ player, isOut }) => player !== you && !isOut)
    .sort((a, b) => b.value - a.value);
  if (rivals.length === 0 || rivals[0].value === rivals[1]?.value) return null;
  return rivals[0].player;
}

type Cells = OpenTurn['cells'];

/**
 * What stands to be lost and won on a board, going by who could take what if it were their turn.
 * Only the largest loss counts in full: the rest can still be moved away.
 */
function weigh(game: OpenGame, view: unknown, cells: Cells, you: number, leader: number | null) {
  const lost: Record<number, number> = {};
  const won: Record<number, number> = {};
  const threats = game.threats?.(view) ?? [];
  const isGuarded = (cell: number) => threats.some(({ to }) => to === cell);
  for (const { from, to } of threats) {
    const [attacker, target] = [cells[from]!, cells[to]!];
    if (target.owner === you) lost[to] = worthOf(game.id, target);
    if (attacker.owner !== you || isGuarded(from)) continue;
    won[to] = worthOf(game.id, target) * (target.owner === leader ? 1.5 : 1);
  }
  const sum = (values: number[], first: number, others: number) =>
    values.sort((a, b) => b - a).reduce((all, v, i) => all + v * (i === 0 ? first : others), 0);
  return { risk: sum(Object.values(lost), 1, 0.3), chance: sum(Object.values(won), 0.25, 0.35) };
}

const stepsBetween = (map: OpenMap, a: number, b: number) => {
  const [first, second] = [a, b].map(cell => map.cells[cell].cube as number[]);
  return Math.max(...first.map((value, axis) => Math.abs(value - second[axis])));
};

/** Attacking with something strong pays; bombs are for anybody */
const strengthOf = (piece: OpenPiece | null) => {
  const rank = Number(piece?.kind);
  return rank ? (10 - rank) / 4 : 1;
};

/** `view` is what `you` may see; the answer is the number of a move */
export function chooseByCharacter(
  game: OpenGame,
  players: number,
  view: unknown,
  turn: Pick<OpenTurn, 'you' | 'step'>,
  character: Character,
  random: () => number
): number {
  const { you, step } = turn;
  const looking = createLookingTurn(game, players, view, you, step, []);
  const { moves, cells } = looking;
  const map = game.map(players);
  const force = (trait: Trait) => (character[trait] ?? USUAL) / USUAL;
  const leader = findLeader(looking);
  const goalTip = map.sides?.[you].goalTip as number | undefined;
  const isArmy = !game.canLookAhead;
  const now = game.threats && weigh(game, view, cells, you, leader);

  const judge = (move: OpenMove): number => {
    let score = random();
    if (move.takes) {
      const isLeader = move.takes.owner === leader;
      const worth = worthOf(game.id, move.takes) * (isLeader ? 0.7 + force('chase') / 2 : 1);
      score += worth * force('greed') * (isArmy ? strengthOf(cells[move.from!]) : 1);
    }
    score += (move.turns ?? 0) * force('greed');
    score += (move.nearer ?? 0) * force('rush');
    if (goalTip !== undefined) {
      // Whoever is far behind goes first
      return score + stepsBetween(map, move.from!, goalTip) * 0.4 * force('together');
    }
    if (move.flip !== undefined) {
      const { risk, chance } = now!;
      return score + 2 * force('curious') - 1 - risk * force('care') + chance * force('greed');
    }
    if (isArmy) return score;

    const next = looking.after(move);
    if (next.result) return next.result.winner === you ? 1000 : score - 1000;
    if (game.threats) {
      const action = game.legalActions(view, you)[move.id];
      const after = weigh(game, game.apply(view, you, action), next.cells, you, leader);
      return score - after.risk * force('care') + after.chance * force('greed');
    }
    const reply = Math.max(...next.moves.map(({ turns = 0 }) => turns));
    return score - (reply / 2) * force('care');
  };

  let best = 0;
  let bestScore = -Infinity;
  for (const move of moves) {
    const score = judge(move);
    if (score > bestScore) [best, bestScore] = [move.id, score];
  }
  return best;
}
