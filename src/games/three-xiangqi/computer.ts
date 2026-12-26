/**
 * Computer opponent for Chinese chess with two or three sides
 * Pure TypeScript - NO React dependencies
 *
 * Alpha-beta, one turn deeper at a time until time is up, and every line ends with a search of
 * captures only, so an exchange is never judged halfway. With two rivals every answer comes from
 * whichever rival hurts most, instead of one after the other: that looks twice as far ahead.
 */

import type { Level, ThinkingOptions } from '../types';
import {
  CANNON,
  CHARIOT,
  ELEPHANT,
  EMPTY,
  GENERAL,
  GUARD,
  HORSE,
  SOLDIER,
  XiangqiAction,
  XiangqiState,
  engine,
  fingerprint,
  homeOf,
  kindOf,
  nextSide,
  ownerOf,
} from './engine';
import { Geometry, getGeometry, toPoint } from './geometry';

export interface LevelSettings {
  maxDepth: number;
  /** Search stops deepening once it has looked at this many positions */
  nodeBudget: number;
  /** Captures followed at the end of each line */
  captureDepth: number;
  /** Random score added to each move, where a soldier at home is worth 10 */
  noise: number;
}

const LEVELS: Record<Level, LevelSettings> = {
  easy: { maxDepth: 1, nodeBudget: 3000, captureDepth: 0, noise: 150 },
  normal: { maxDepth: 1, nodeBudget: 6000, captureDepth: 2, noise: 14 },
  hard: { maxDepth: 12, nodeBudget: 60000, captureDepth: 6, noise: 1 },
};

/** Worth of each kind of piece: general, guard, elephant, horse, chariot, cannon, soldier */
const VALUES = [0, 22, 22, 90, 200, 96, 10];
const MATE = 100000;
/** How much the rivals' pieces count next to the own ones, when there are two rivals */
const RIVAL_WEIGHT = 0.5;
/** Worth of knocking a rival out, besides getting its pieces */
const MATED_RIVAL_BONUS = 200;
/** A capture that cannot bring the score back within this is not worth a look */
const CAPTURE_MARGIN = 40;
/** What a quiet move can gain at the most, near enough */
const QUIET_MARGIN = 60;
/** Checks make a line longer only this far ahead */
const MOST_EXTENDED = 12;
const REPEAT_PENALTY = 40;
const CELLS = 64;
const MOVE = 256;

/** What standing on a point adds to a piece */
function placeWorth(kind: number, isAtHome: boolean, row: number, file: number): number {
  const edge = Math.abs(file - 4);
  switch (kind) {
    case SOLDIER:
      if (isAtHome) return file === 4 ? 4 : row === 4 ? 3 : 0;
      return row === 0 ? 4 : 14 + (4 - edge) * 3 + (row < 3 ? 6 : 0);
    case HORSE:
      if (isAtHome) return row === 0 ? -6 : edge === 4 ? -4 : row >= 2 ? 3 : 0;
      return (edge === 4 ? 0 : 8) + (row >= 1 && row <= 3 ? 5 : 0);
    case CHARIOT:
      return isAtHome ? (row === 0 && edge === 4 ? -8 : 4 - edge) : 8;
    case CANNON:
      return (file === 4 ? 6 : 0) + (!isAtHome && row === 0 ? 5 : 0);
    case GENERAL:
      return row === 0 ? (file === 4 ? 6 : 2) : -8 * row;
    case ELEPHANT:
      return file === 4 ? 3 : file === 0 || file === 8 ? -3 : 0;
    default:
      return file === 4 ? 2 : 0;
  }
}

/** A position being searched. Moves are played on it and taken back. */
export class Position {
  readonly board: number[];
  private readonly geometry: Geometry;
  readonly out: boolean[];
  readonly general: number[];
  /** What each side has, by kind and place */
  readonly worth: number[];
  /** Points each side has a piece on, and where in that list a point stands */
  private readonly places: number[][];
  private readonly placeOf: number[];
  /** Per general's point: points where a move can open or close a line to it */
  private readonly zones: boolean[][] = [];
  private readonly tables: number[][];
  private readonly keys: number[];
  /** Fingerprint of the position, kept up to date in two halves */
  private hashA = 0;
  private hashB = 0;

  constructor(state: XiangqiState) {
    this.geometry = getGeometry(state.sides);
    this.board = [...state.board];
    this.out = [...state.out];
    this.general = this.out.map(() => -1);
    this.worth = this.out.map(() => 0);
    this.places = this.out.map(() => []);
    this.placeOf = this.board.map(() => -1);

    const { sides, points } = this.geometry;
    this.tables = tablesFor(sides);
    this.keys = keysFor(points);

    this.board.forEach((cell, at) => {
      if (cell !== EMPTY) this.put(cell, at);
    });
  }

  private put(cell: number, at: number): void {
    const owner = ownerOf(cell);
    this.board[at] = cell;
    this.placeOf[at] = this.places[owner].length;
    this.places[owner].push(at);
    this.worth[owner] += this.tables[cell][at];
    if (kindOf(cell) === GENERAL) this.general[owner] = at;
    this.mix(cell, at);
  }

  private take(at: number): void {
    const cell = this.board[at];
    const owner = ownerOf(cell);
    const list = this.places[owner];
    const last = list.pop()!;
    if (last !== at) {
      list[this.placeOf[at]] = last;
      this.placeOf[last] = this.placeOf[at];
    }
    this.board[at] = EMPTY;
    this.worth[owner] -= this.tables[cell][at];
    this.mix(cell, at);
  }

  private mix(cell: number, at: number): void {
    const key = (cell * MOVE + at) * 2;
    this.hashA ^= this.keys[key];
    this.hashB ^= this.keys[key + 1];
  }

  /** For the table of positions seen, one number for each position and side to move */
  key(isMine: boolean): number {
    // As many bits as a number holds without rounding
    return ((this.hashA & 0xfffff) * 0x100000000 + (this.hashB >>> 0)) * 2 + (isMine ? 1 : 0);
  }

  /** Returns what stood there, to hand back to `undo` */
  play(move: number): number {
    const from = Math.floor(move / MOVE);
    const to = move % MOVE;
    const cell = this.board[from];
    const taken = this.board[to];
    if (taken !== EMPTY) this.take(to);
    this.take(from);
    this.put(cell, to);
    return taken;
  }

  undo(move: number, taken: number): void {
    const from = Math.floor(move / MOVE);
    const to = move % MOVE;
    const cell = this.board[to];
    this.take(to);
    this.put(cell, from);
    if (taken !== EMPTY) this.put(taken, to);
  }

  private zoneOf(point: number): boolean[] {
    let zone = this.zones[point];
    if (!zone) {
      zone = this.board.map(() => false);
      this.geometry.rays[point].forEach(ray => ray.points.forEach(at => (zone[at] = true)));
      this.geometry.horseInto[point].forEach(({ leg }) => (zone[leg] = true));
      this.zones[point] = zone;
    }
    return zone;
  }

  /** Could this move leave the own general in check, when it was not in check before? */
  isRisky(move: number, side: number): boolean {
    const from = Math.floor(move / MOVE);
    const general = this.general[side];
    if (from === general) return true;
    const zone = this.zoneOf(general);
    return zone[from] || zone[move % MOVE];
  }

  /** The first side found giving check, or -1 */
  checkerOf(side: number): number {
    const { board, geometry } = this;
    const point = this.general[side];
    const rays = geometry.rays[point];
    for (let r = 0; r < rays.length; r++) {
      const { points } = rays[r];
      let screens = 0;
      for (let i = 0; i < points.length; i++) {
        const cell = board[points[i]];
        if (cell === EMPTY) continue;
        const owner = OWNER[cell];
        if (owner !== side) {
          const kind = KIND[cell];
          if (screens === 0 ? kind === CHARIOT || kind === GENERAL : kind === CANNON) return owner;
        }
        if (++screens === 2) break;
      }
    }
    const jumps = geometry.horseInto[point];
    for (let j = 0; j < jumps.length; j++) {
      const cell = board[jumps[j].to];
      if (cell === EMPTY || KIND[cell] !== HORSE || OWNER[cell] === side) continue;
      if (board[jumps[j].leg] === EMPTY) return OWNER[cell];
    }
    for (let home = 0; home < geometry.sides; home++) {
      const steps = geometry.soldierInto[home][point];
      for (let s = 0; s < steps.length; s++) {
        const cell = board[steps[s]];
        if (cell === EMPTY || KIND[cell] !== SOLDIER || OWNER[cell] === side) continue;
        if (HOME[cell] === home) return OWNER[cell];
      }
    }
    return -1;
  }

  /** Moves of a side, not looking at its general's safety. Generals are never taken. */
  moves(side: number, capturesOnly: boolean, into: number[]): void {
    const { board, geometry } = this;
    const list = this.places[side];
    const visit = (from: number, to: number) => {
      const target = board[to];
      if (target === EMPTY) {
        if (!capturesOnly) into.push(from * MOVE + to);
      } else if (OWNER[target] !== side && KIND[target] !== GENERAL) {
        into.push(from * MOVE + to);
      }
    };

    for (let p = 0; p < list.length; p++) {
      const from = list[p];
      const cell = board[from];
      const kind = KIND[cell];
      if (kind === CHARIOT || kind === CANNON) {
        const rays = geometry.rays[from];
        for (let r = 0; r < rays.length; r++) {
          const { points, from: first } = rays[r];
          let i = 0;
          for (; i < points.length && board[points[i]] === EMPTY; i++) {
            if (!capturesOnly && i >= first) into.push(from * MOVE + points[i]);
          }
          if (kind === CANNON) for (i++; i < points.length && board[points[i]] === EMPTY; i++);
          if (i < points.length && i >= first) visit(from, points[i]);
        }
      } else if (kind === HORSE || kind === ELEPHANT) {
        const jumps = (kind === HORSE ? geometry.horse : geometry.elephant)[from];
        for (let j = 0; j < jumps.length; j++) {
          if (board[jumps[j].leg] === EMPTY) visit(from, jumps[j].to);
        }
      } else {
        const steps =
          kind === GENERAL
            ? geometry.general[from]
            : kind === GUARD
              ? geometry.guard[from]
              : geometry.soldier[HOME[cell]][from];
        for (let s = 0; s < steps.length; s++) visit(from, steps[s]);
      }
    }
  }
}

/** Looked up instead of worked out, because the search asks all the time */
const cells = Array.from({ length: CELLS }, (_, cell) => cell);
const OWNER = cells.map(cell => (cell === EMPTY ? -1 : ownerOf(cell)));
const KIND = cells.map(cell => (cell === EMPTY ? -1 : kindOf(cell)));
const HOME = cells.map(cell => (cell === EMPTY ? -1 : homeOf(cell)));

const tableCache = new Map<number, number[][]>();

/** Worth of every cell value on every point */
function tablesFor(sides: number): number[][] {
  let tables = tableCache.get(sides);
  if (!tables) {
    const { points } = getGeometry(sides);
    const all = Array.from({ length: points }, (_, at) => toPoint(at));
    tables = cells.map(cell =>
      all.map(({ side, row, file }) => {
        const kind = KIND[cell];
        if (kind < 0) return 0;
        // A soldier's way forward stays the one it set out on
        const home = kind === SOLDIER ? HOME[cell] : OWNER[cell];
        return VALUES[kind] + placeWorth(kind, side === home, row, file);
      })
    );
    tableCache.set(sides, tables);
  }
  return tables;
}

const keyCache = new Map<number, number[]>();

/** Fixed pseudo-random numbers for the fingerprints */
function keysFor(points: number): number[] {
  let keys = keyCache.get(points);
  if (!keys) {
    let seed = 20261226;
    keys = Array.from({ length: CELLS * MOVE * 2 }, () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
      return mixed ^ (mixed >>> 14);
    });
    keyCache.set(points, keys);
  }
  return keys;
}

interface Remembered {
  depth: number;
  score: number;
  /** 0 exact, 1 at least, -1 at most */
  bound: number;
  move: number;
}

class Search {
  nodes = 0;
  isStopped = false;
  private readonly table = new Map<number, Remembered>();
  /** How often a quiet move turned out strong */
  private readonly history: number[] = new Array(MOVE * MOVE).fill(0);
  private readonly rivals: number[];
  private readonly weight: number;

  constructor(
    private readonly position: Position,
    private readonly me: number,
    private readonly settings: LevelSettings,
    private readonly isPastDeadline: () => boolean
  ) {
    this.rivals = position.out.flatMap((isOut, side) => (isOut || side === me ? [] : [side]));
    this.weight = this.rivals.length > 1 ? RIVAL_WEIGHT : 1;
  }

  evaluate(): number {
    const { worth } = this.position;
    let score = worth[this.me];
    for (let i = 0; i < this.rivals.length; i++) score -= worth[this.rivals[i]] * this.weight;
    return score;
  }

  /** Worth of a position where `side` cannot move any more: whoever gave check gets its pieces */
  private fallen(side: number, ply: number): number {
    if (side === this.me) return -MATE + ply;
    if (this.rivals.length === 1) return MATE - ply;
    const army = this.position.worth[side];
    // To another rival nothing changes in the sum, but one strong rival is worse than two
    return this.position.checkerOf(side) === this.me
      ? this.evaluate() + army * (1 + this.weight) + MATED_RIVAL_BONUS - ply
      : this.evaluate() - MATED_RIVAL_BONUS / 2 + ply;
  }

  private shouldStop(): boolean {
    this.nodes += 1;
    if (this.nodes > this.settings.nodeBudget) this.isStopped = true;
    else if (this.nodes % 32 === 0 && this.isPastDeadline()) this.isStopped = true;
    return this.isStopped;
  }

  /** Most promising first: the best move of an earlier look, then big captures */
  private sort(moves: number[], first: number): void {
    const { board } = this.position;
    const rank = new Map<number, number>();
    for (const move of moves) {
      const taken = board[move % MOVE];
      if (move === first) rank.set(move, 1e9);
      else if (taken === EMPTY) rank.set(move, this.history[move]);
      else {
        const taker = board[Math.floor(move / MOVE)];
        rank.set(move, 1e7 + VALUES[KIND[taken]] * 100 - VALUES[KIND[taker]]);
      }
    }
    moves.sort((a, b) => rank.get(b)! - rank.get(a)!);
  }

  /** Is there a way out of a check among these moves? */
  private canMove(side: number, moves: number[]): boolean {
    const { position } = this;
    return moves.some(move => {
      if (OWNER[position.board[Math.floor(move / MOVE)]] !== side) return false;
      const taken = position.play(move);
      const isSafe = position.checkerOf(side) < 0;
      position.undo(move, taken);
      return isSafe;
    });
  }

  /** Captures only; anyone may also decline */
  private captures(isMine: boolean, depth: number, alpha: number, beta: number): number {
    const { position } = this;
    const now = this.evaluate();
    let best = now;
    if (depth === 0 || this.shouldStop()) return best;
    if (isMine ? best >= beta : best <= alpha) return best;
    if (isMine) alpha = Math.max(alpha, best);
    else beta = Math.min(beta, best);

    const moves: number[] = [];
    if (isMine) position.moves(this.me, true, moves);
    else this.rivals.forEach(side => position.moves(side, true, moves));
    this.sort(moves, -1);
    for (const move of moves) {
      const { board } = position;
      const target = board[move % MOVE];
      // Rivals taking each other does not hurt
      if (!isMine && OWNER[target] !== this.me) continue;
      const most = VALUES[KIND[target]] + CAPTURE_MARGIN;
      if (isMine ? now + most <= alpha : now - most >= beta) continue;

      const side = OWNER[board[Math.floor(move / MOVE)]];
      const isRisky = position.isRisky(move, side);
      const taken = position.play(move);
      if (isRisky && position.checkerOf(side) >= 0) {
        position.undo(move, taken);
        continue;
      }
      const score = this.captures(!isMine, depth - 1, alpha, beta);
      position.undo(move, taken);
      if (isMine ? score > best : score < best) best = score;
      if (isMine) alpha = Math.max(alpha, best);
      else beta = Math.min(beta, best);
      if (alpha >= beta) break;
    }
    return best;
  }

  /**
   * Turns go to and fro between the computer and its rivals, of whom the one that hurts most
   * plays. Scores are always from the computer's own point of view.
   */
  search(isMine: boolean, depth: number, alpha: number, beta: number, ply: number): number {
    const { position, me, rivals } = this;
    if (depth === 0) return this.captures(isMine, this.settings.captureDepth, alpha, beta);
    if (this.shouldStop()) return 0; // The caller throws this away

    const key = position.key(isMine);
    const known = this.table.get(key);
    if (known && known.depth >= depth && Math.abs(known.score) < MATE / 2) {
      if (known.bound === 0) return known.score;
      if (known.bound > 0 && known.score >= beta) return known.score;
      if (known.bound < 0 && known.score <= alpha) return known.score;
    }

    const sides = isMine ? [me] : rivals;
    const moves: number[] = [];
    const inCheck = position.out.map(() => false);
    for (const mover of sides) {
      inCheck[mover] = position.checkerOf(mover) >= 0;
      position.moves(mover, false, moves);
    }

    // Two rivals: a mate happens, whatever the other one would rather do
    if (sides.length > 1) {
      const mated = sides.find(side => inCheck[side] && !this.canMove(side, moves));
      if (mated !== undefined) return this.fallen(mated, ply);
    }

    // Good enough even after passing the turn: then the real moves are as well
    if (depth >= 2 && !inCheck.includes(true)) {
      const now = this.evaluate();
      if (isMine ? now >= beta : now <= alpha) {
        const low = isMine ? beta - 1 : alpha;
        const score = this.search(!isMine, depth - 2, low, low + 1, ply + 1);
        if (this.isStopped) return 0;
        if (isMine ? score >= beta : score <= alpha) return score;
      }
    }

    // A check has to be answered, so look one turn further
    const nextDepth = inCheck[me] && ply < MOST_EXTENDED ? depth : depth - 1;
    this.sort(moves, known?.move ?? -1);

    // On the last turn, a quiet move cannot make up for being this far behind
    const now = this.evaluate();
    const isLost =
      depth === 1 &&
      !inCheck.includes(true) &&
      (isMine ? now + QUIET_MARGIN <= alpha : now - QUIET_MARGIN >= beta);

    const startAlpha = alpha;
    const startBeta = beta;
    const canMove = position.out.map(() => false);
    let best = isMine ? -Infinity : Infinity;
    let bestMove = -1;
    for (const move of moves) {
      const mover = OWNER[position.board[Math.floor(move / MOVE)]];
      if (isLost && position.board[move % MOVE] === EMPTY) {
        canMove[mover] = true;
        best = isMine ? Math.max(best, now + QUIET_MARGIN) : Math.min(best, now - QUIET_MARGIN);
        continue;
      }
      const mayExpose = inCheck[mover] || position.isRisky(move, mover);
      const taken = position.play(move);
      if (mayExpose && position.checkerOf(mover) >= 0) {
        position.undo(move, taken);
        continue;
      }
      canMove[mover] = true;
      const score = this.search(!isMine, nextDepth, alpha, beta, ply + 1);
      position.undo(move, taken);
      if (this.isStopped) return 0;
      if (isMine ? score > best : score < best) {
        best = score;
        bestMove = move;
      }
      if (isMine) alpha = Math.max(alpha, best);
      else beta = Math.min(beta, best);
      if (alpha >= beta) {
        if (taken === EMPTY) this.history[move] += depth * depth;
        break;
      }
    }

    // Nobody left a way to go on: mated, or stuck
    if (alpha < beta) {
      const stuck = sides.find(side => !canMove[side]);
      if (stuck !== undefined) {
        const score = this.fallen(stuck, ply);
        best = sides.length > 1 ? Math.max(best, score) : score;
      }
    }

    const bound = best >= startBeta ? 1 : best <= startAlpha ? -1 : 0;
    this.table.set(key, { depth, score: best, bound, move: bestMove });
    return best;
  }
}

export interface Thought {
  action: XiangqiAction;
  depth: number;
  nodes: number;
}

export function think(
  state: XiangqiState,
  me: number,
  level: Level | LevelSettings,
  { random, isPastDeadline }: Pick<ThinkingOptions, 'random' | 'isPastDeadline'>
): Thought {
  const settings = typeof level === 'string' ? LEVELS[level] : level;
  const position = new Position(state);
  const search = new Search(position, me, settings, isPastDeadline);

  const choices = engine.legalActions(state, me).map(action => {
    const move = action.from * MOVE + action.to;
    const taken = position.play(move);
    const isRepeat = state.seen.includes(fingerprint(position.board, nextSide(state, me)));
    const score = search.evaluate();
    position.undo(move, taken);
    return {
      action,
      move,
      score,
      extra: random() * settings.noise - (isRepeat ? REPEAT_PENALTY : 0),
    };
  });
  choices.sort((a, b) => b.score - a.score);

  let reached = 0;
  for (let depth = 1; depth <= settings.maxDepth; depth++) {
    const scores: number[] = [];
    let best = -Infinity;
    for (const { move, extra } of choices) {
      const taken = position.play(move);
      const score = search.search(false, depth, best - extra, Infinity, 1) + extra;
      position.undo(move, taken);
      if (search.isStopped) break;
      scores.push(score);
      best = Math.max(best, score);
    }
    // The best move of last time goes first, so even a broken-off round can improve on it
    const isDone = scores.length === choices.length;
    if (!isDone && scores.length < 2) break;
    choices.forEach((choice, i) => (choice.score = i < scores.length ? scores[i] : -Infinity));
    choices.sort((a, b) => b.score - a.score);
    if (!isDone) break;
    reached = depth;
    if (best > MATE / 2) break;
  }
  return { action: choices[0].action, depth: reached, nodes: search.nodes };
}

export function chooseAction(
  view: XiangqiState,
  player: number,
  level: Level,
  options: ThinkingOptions
): XiangqiAction {
  return think(view, player, level, options).action;
}
