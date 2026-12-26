/**
 * The computer players. They get the same view as a person on that side: other armies are question
 * marks, and all they go by is what can be told from the board and from earlier clashes.
 */

import { Level, ThinkingOptions } from '../types';
import { Chances, readChances, sampleArmies } from './beliefs';
import {
  ArmyAction,
  ArmyState,
  NOBODY,
  QUIET_LIMIT,
  engine,
  isPreparing,
  kindOf,
  movesOf,
  sideOf,
} from './engine';
import {
  ARMY_SIZE,
  NODES,
  RAIL_RUNS,
  RAIL_STEPS,
  ROAD_STEPS,
  SIDES,
  basesOf,
  isBase,
  isCamp,
} from './map';
import { BOMB, FLAG, KINDS, MINE, SAPPER, clash } from './pieces';

/** Worth of each kind, in the order of KINDS */
const WORTH = [50, 34, 24, 16, 11, 8, 5, 3.5, 6, 15, 8, 160];
const K = KINDS.length;
const SAPPER_KIND = KINDS.indexOf(SAPPER);
const BOMB_KIND = KINDS.indexOf(BOMB);
const MINE_KIND = KINDS.indexOf(MINE);
const FLAG_KIND = KINDS.indexOf(FLAG);

/** Outcome of a clash as [attacker lost, defender lost], by kind */
const LOSSES = Array.from({ length: K }, (_, a) =>
  Array.from({ length: K }, (__, d) => {
    const left = clash(KINDS[a], KINDS[d]);
    return [left === 'attacker' ? 0 : 1, left === 'defender' ? 0 : 1];
  })
);

/** How well a level plays */
export interface Skill {
  /** Remembers how clashes ended */
  remembers: boolean;
  /** Random part of every judgement */
  noise: number;
  /** Weight of what could be lost to the next player */
  care: number;
  /** Weight of getting closer to a rival flag */
  drive: number;
  /** Weight of keeping rivals from its own flag */
  guard: number;
  /** A rival's loss against its own */
  greed: number;
  /** Fear of bombs for pieces that have shown their strength */
  bombs: number;
  /** Possible worlds in which to try the best moves out, and how many of those moves */
  worlds: number;
  tries: number;
  /** Weight of what came out */
  trust: number;
}

const NORMAL: Skill = {
  remembers: true,
  noise: 3,
  care: 0.5,
  drive: 1,
  guard: 0.4,
  greed: 1,
  bombs: 0.1,
  worlds: 0,
  tries: 1,
  trust: 0,
};

export const SKILLS: Record<Level, Skill> = {
  easy: { ...NORMAL, remembers: false, noise: 9, care: 0, drive: 0.8, guard: 0 },
  normal: NORMAL,
  hard: { ...NORMAL, noise: 0.3, care: 1, worlds: 10, tries: 6, trust: 0.5 },
};
/** How the hard computer expects the others to answer */
const REPLIES: Skill = { ...NORMAL, noise: 1 };

/** How eagerly each kind goes forward */
const EAGERNESS = [0.5, 0.9, 1, 1, 0.9, 0.8, 0.8, 0.7, 0.4, 0.5, 0, 0];

type Move = Extract<ArmyAction, { type: 'move' }>;

/** Marks which points a search has seen: seenAt[node] === round means it has */
const seenAt = new Int32Array(NODES);
const queue = new Int32Array(NODES);
let round = 0;

/**
 * Tell `visit` about every piece of another side that could go to `node` in one move, if its kind
 * allows it. The ways that only sappers can go are looked at when asked for.
 */
function eachVisitor(
  board: number[],
  node: number,
  me: number,
  sappers: boolean,
  visit: (piece: number) => void
): void {
  round++;
  seenAt[node] = round;
  const meet = (at: number) => {
    if (seenAt[at] === round) return;
    seenAt[at] = round;
    if (sideOf(board[at]) !== me && !isBase(at)) visit(board[at]);
  };
  for (const at of ROAD_STEPS[node]) if (board[at] !== NOBODY) meet(at);
  for (const run of RAIL_RUNS[node]) {
    for (const at of run) {
      if (board[at] === NOBODY) continue;
      meet(at);
      break;
    }
  }
  if (!sappers || RAIL_RUNS[node].length === 0) return;
  let end = 0;
  queue[end++] = node;
  for (let i = 0; i < end; i++) {
    for (const at of RAIL_STEPS[queue[i]]) {
      if (seenAt[at] === round) continue;
      if (board[at] !== NOBODY) {
        meet(at);
      } else {
        seenAt[at] = round;
        queue[end++] = at;
      }
    }
  }
}

/** Roughly how much work it is for `side` to get from each point to a flag at `goals` */
function distancesTo(
  goals: { node: number; extra: number }[],
  board: number[],
  side: number,
  chances: Chances
): number[] {
  const distance = Array.from({ length: NODES }, () => Infinity);
  const toDo: number[] = [];
  for (const { node, extra } of goals) {
    distance[node] = extra;
    toDo.push(node);
  }
  for (let i = 0; i < toDo.length; i++) {
    const node = toDo[i];
    const piece = board[node];
    let enter = 0;
    if (piece !== NOBODY) {
      enter = sideOf(piece) === side ? 0.4 : 1 + 3 * chances[piece][MINE_KIND];
    }
    const relax = (from: number, step: number) => {
      const total = distance[node] + enter + step;
      if (total < distance[from] - 1e-9) {
        distance[from] = total;
        toDo.push(from);
      }
    };
    for (const from of ROAD_STEPS[node]) if (!isBase(from)) relax(from, 1);
    for (const from of RAIL_STEPS[node]) relax(from, 0.4);
  }
  return distance;
}

interface Thoughts {
  view: ArmyState;
  me: number;
  skill: Skill;
  chances: Chances;
  /** Work left to the nearest rival flag, from each point */
  toRivals: number[];
  recent: ArmyState[];
  /** Clashes won so far, by piece */
  wins: number[];
  /** What stands to be lost where each piece is now, once worked out */
  dangers: Map<number, number>;
  /** Answers of gainOf, once worked out */
  gains: number[];
}

/** How likely each kind is to attack a piece it does not know, in the order of KINDS */
const BOLDNESS = [0.4, 0.7, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.15];

/** What a piece is likely to win by attacking a piece of `kind`, bombs left aside */
function gainOf({ chances, skill, gains }: Thoughts, piece: number, kind: number): number {
  const at = piece * K + kind;
  if (gains[at] === undefined) {
    let gain = 0;
    for (let k = 0; k <= SAPPER_KIND; k++) {
      const [theirs, own] = LOSSES[k][kind];
      gain +=
        chances[piece][k] * BOLDNESS[k] * (own * WORTH[kind] - theirs * WORTH[k] * skill.greed);
    }
    gains[at] = gain;
  }
  return gains[at];
}

/** What the next player is likely to win by attacking `node`, against what it would lose there */
function dangerAt(thoughts: Thoughts, board: number[], node: number, kind: number): number {
  const { chances, me, skill, wins } = thoughts;
  if (isCamp(node)) return 0;
  // A piece that has won clashes is one to throw a bomb at
  const bombed = 0.15 + skill.bombs * Math.min(wins[board[node]], 3);
  const byBomb = bombed * (WORTH[kind] - WORTH[BOMB_KIND] * skill.greed);
  let worst = 0;
  // A sapper only beats mines, and those never go anywhere
  eachVisitor(board, node, me, false, piece => {
    const cost = gainOf(thoughts, piece, kind) + chances[piece][BOMB_KIND] * byBomb;
    if (cost > worst) worst = cost;
  });
  return worst;
}

function judge(thoughts: Thoughts, { from, to }: Move): number {
  const { view, skill, chances, toRivals, recent } = thoughts;
  const piece = view.board[from];
  const kind = KINDS.indexOf(kindOf(view, piece));
  const target = view.board[to];
  let score = 0;
  let survives = 1;

  if (target !== NOBODY) {
    let loss = 0;
    for (let k = 0; k < K; k++) {
      const [own, theirs] = LOSSES[kind][k];
      score += chances[target][k] * (theirs * WORTH[k] * skill.greed - own * WORTH[kind]);
      loss += chances[target][k] * own;
    }
    survives = 1 - loss;
    // A rival close to the own flag is worth more
    score += 0.5; // Something has to happen
  }

  const board = [...view.board];
  board[from] = NOBODY;
  board[to] = piece;
  let danger = thoughts.dangers.get(from);
  if (danger === undefined) {
    danger = dangerAt(thoughts, view.board, from, kind);
    thoughts.dangers.set(from, danger);
  }
  score += skill.care * danger;
  score -= skill.care * survives * dangerAt(thoughts, board, to, kind);
  if (isBase(to) && chances[target]?.[FLAG_KIND] !== 1) score -= survives * WORTH[kind] * 0.5;

  const hurry = 1 + (3 * view.quiet) / QUIET_LIMIT;
  score += skill.drive * hurry * EAGERNESS[kind] * survives * (toRivals[from] - toRivals[to]);

  if (skill.guard > 0) score -= skill.guard * flagRisk(thoughts, board, target, survives);

  for (const { board: old } of recent) {
    if (old[to] === piece && old[from] === NOBODY) score -= 1.2;
  }
  return score;
}

/** What the own flag stands to lose if a rival can walk into it next turn */
function flagRisk(
  { me, view, chances }: Thoughts,
  board: number[],
  attacked: number,
  survives: number
): number {
  const base = basesOf(me).find(node => {
    const piece = view.board[node];
    return piece !== NOBODY && kindOf(view, piece) === FLAG;
  });
  if (base === undefined) return 0; // Only in an imagined world
  let risk = 0;
  const canWalkIn = (piece: number) => {
    let moves = 0;
    for (let k = 0; k <= BOMB_KIND; k++) moves += chances[piece][k];
    risk = Math.max(risk, moves);
  };
  eachVisitor(board, base, me, true, canWalkIn);
  // Attacking it may fail, and then it is still there
  if (attacked !== NOBODY && risk === 0) {
    eachVisitor(view.board, base, me, true, piece => {
      if (piece === attacked) risk = (1 - survives) * 0.8;
    });
  }
  return risk * WORTH[FLAG_KIND] * 0.6;
}

/** Where `side` wants to go: every place a rival flag may stand, the likelier the better */
function wayToRivals(view: ArmyState, side: number, chances: Chances): number[] {
  const goals = Array.from({ length: SIDES }, (_, rival) => rival)
    .filter(rival => rival !== side && !view.out[rival])
    .flatMap(rival =>
      basesOf(rival).flatMap(node => {
        const piece = view.board[node];
        const isFlag = piece === NOBODY ? 0 : chances[piece][FLAG_KIND];
        return isFlag > 0 ? [{ node, extra: 3 * (1 - isFlag) }] : [];
      })
    );
  return distancesTo(goals, view.board, side, chances);
}

function countWins({ clashes }: ArmyState): number[] {
  const wins = Array.from({ length: SIDES * ARMY_SIZE }, () => 0);
  for (const [attacker, defender, outcome] of clashes) {
    if (outcome === 'attacker') wins[attacker]++;
    if (outcome === 'defender') wins[defender]++;
  }
  return wins;
}

type Ranked = { action: Move; score: number };

function rank(thoughts: Thoughts, options: ThinkingOptions): Ranked[] {
  const { view, me, skill } = thoughts;
  const ranked: Ranked[] = [];
  for (const action of movesOf(view, me) as Move[]) {
    ranked.push({ action, score: judge(thoughts, action) + skill.noise * options.random() });
    if (options.isPastDeadline()) break;
  }
  return ranked;
}

const best = (ranked: Ranked[]) => ranked.reduce((a, b) => (b.score > a.score ? b : a)).action;

export function chooseWith(
  skill: Skill,
  view: ArmyState,
  me: number,
  options: ThinkingOptions
): ArmyAction {
  if (isPreparing(view)) {
    const setups = engine.legalActions(view, me);
    return setups[Math.floor(options.random() * setups.length)];
  }

  const chances = readChances(view, skill.remembers);
  const thoughts: Thoughts = {
    view,
    me,
    skill,
    chances,
    toRivals: wayToRivals(view, me, chances),
    recent: (options.recent as ArmyState[]).slice(-9),
    wins: countWins(view),
    dangers: new Map(),
    gains: [],
  };
  const ranked = rank(thoughts, options).sort((a, b) => b.score - a.score);
  if (skill.worlds === 0) return ranked[0].action;
  return best(tryOut(thoughts, ranked.slice(0, skill.tries), options));
}

/** Who is ahead once everything is known: the own army against the average rival */
function valueOf(state: ArmyState, me: number): number {
  const worth = [0, 0, 0];
  for (const piece of state.board) {
    if (piece !== NOBODY) {
      worth[sideOf(piece)] += WORTH[KINDS.indexOf(state.armies[sideOf(piece)][piece % ARMY_SIZE])];
    }
  }
  const rivals = worth.reduce((sum, value, side) => (side === me ? sum : sum + value), 0);
  return worth[me] - rivals / 2;
}

/** Judge the best moves again, by the answers to them in a few worlds that could be the real one */
function tryOut(thoughts: Thoughts, ranked: Ranked[], options: ThinkingOptions): Ranked[] {
  const { view, me, chances, skill, wins } = thoughts;
  // What somebody who only watched can tell; the rivals go by that and by their own pieces
  const watched = readChances(engine.viewFor(view, null));
  const ways = view.out.map((isOut, side) =>
    isOut || side === me ? [] : wayToRivals(view, side, watched)
  );
  const gains: number[][] = view.out.map(() => []);
  const answer = (state: ArmyState): Move => {
    const rival: Thoughts = {
      view: state,
      me: state.turn,
      skill: REPLIES,
      chances: watched,
      toRivals: ways[state.turn],
      recent: [],
      wins,
      dangers: new Map(),
      gains: gains[state.turn],
    };
    return best(rank(rival, { ...options, isPastDeadline: () => false }));
  };

  const totals = ranked.map(() => 0);
  let worlds = 0;
  for (; worlds < skill.worlds; worlds++) {
    const armies = sampleArmies(chances, options.random);
    armies[me] = view.armies[me];
    const values: number[] = [];
    for (const { action } of ranked) {
      if (options.isPastDeadline()) break;
      let state = engine.apply({ ...view, armies }, me, action);
      while (!state.end && state.turn !== me) {
        state = engine.apply(state, state.turn, answer(state));
      }
      values.push(valueOf(state, me));
    }
    if (values.length < ranked.length) break; // Out of time: this world says nothing yet
    values.forEach((value, i) => (totals[i] += value));
  }
  return ranked.map(({ action, score }, i) => ({
    action,
    score: score + (skill.trust * totals[i]) / Math.max(worlds, 1),
  }));
}

export const chooseAction = (
  view: ArmyState,
  player: number,
  level: Level,
  options: ThinkingOptions
): ArmyAction => chooseWith(SKILLS[level], view, player, options);
