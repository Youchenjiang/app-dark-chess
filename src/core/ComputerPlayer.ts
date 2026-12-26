/**
 * Computer opponent for every mode
 * Pure TypeScript - NO React dependencies
 *
 * The computer plays fair: a face-down piece is only ever "one of the pieces still hidden",
 * never the piece that is really there. The one exception is `peeks`, for cheat mode.
 *
 * Moves are searched with alpha-beta, treating everyone else as one opponent, and every line
 * ends with a search of captures only so an exchange is never judged halfway. A flip is worth
 * the average over everything the piece could turn out to be.
 */

import { Action, Board, Match, Piece, PieceType } from './types';
import { DRAW_COUNTER_START, getLegalMoves } from './GameEngine';

export type ComputerLevel = 'easy' | 'normal' | 'hard';

interface LevelSettings {
  /** Turns searched in full after the computer's own action */
  maxDepth: number;
  /** Search stops deepening once it has looked at this many positions */
  nodeBudget: number;
  /** Turns of captures followed at the end of each line */
  captureDepth: number;
  /** Random score added to each action, in units of piece value */
  noise: number;
  /**
   * Hard against two rivals: sees what the third side can take when the next one declines,
   * counts captures and room to move, and flips only where that is worth it
   */
  isSharp?: boolean;
}

const LEVELS: Record<ComputerLevel, LevelSettings> = {
  easy: { maxDepth: 0, nodeBudget: 0, captureDepth: 0, noise: 3 },
  normal: { maxDepth: 1, nodeBudget: 2000, captureDepth: 3, noise: 0.8 },
  hard: { maxDepth: 6, nodeBudget: 8000, captureDepth: 4, noise: 0.05 },
};

/** Hard, once there are two rivals */
const SHARP_LEVEL: LevelSettings = {
  maxDepth: 2,
  nodeBudget: 8000,
  captureDepth: 3,
  noise: 0.05,
  isSharp: true,
};
/** Worth of being one capture ahead of the best rival; most captures can win the match */
const CAPTURE_LEAD_WEIGHT = 2;
/** Worth of each move a side has; captures count double */
const MOBILITY_WEIGHT = 0.03;

const TYPES: PieceType[] = ['King', 'Guard', 'Minister', 'Rook', 'Horse', 'Cannon', 'Pawn'];

/** Worth of each type (same order as TYPES) by what it can reach; there are no ranks */
const THREE_KINGDOMS_VALUES = [9, 3.5, 4, 9, 6, 7, 3];
/** Worth of each type (same order as TYPES) by what it can capture and what threatens it */
const CLASSIC_VALUES = [12, 9, 6, 4.5, 3, 6.5, 2];

/** How much a player cares about the others' pieces, next to their own */
const THREE_PLAYER_RIVAL_WEIGHT = 0.4;
/** Chance per turn that a teamed-up computer plays for the team; always leaves no way to win */
const TEAM_CHANCE = 0.7;
/** Worth of pieces while playing for the team: the target's, and the partner's */
const TARGET_WEIGHT = 1;
const PARTNER_WEIGHT = 0.3;
const WIN_SCORE = 1000;
const PRESSURE_MAX_PIECES = 14;
/** Flips worked out per turn; the rest are not looked at, which keeps phones quick */
const MAX_FLIPS = 10;

// A cell is EMPTY, HIDDEN, or FIRST_PIECE + faction * 7 + type
const EMPTY = 0;
const HIDDEN = 1;
const FIRST_PIECE = 2;
const TYPE_COUNT = 7;
const KING = 0;
const GUARD = 1;
const MINISTER = 2;
const ROOK = 3;
const HORSE = 4;
const CANNON = 5;

const factionOf = (cell: number) => Math.floor((cell - FIRST_PIECE) / TYPE_COUNT);
const typeOf = (cell: number) => (cell - FIRST_PIECE) % TYPE_COUNT;

// A search move packs both positions into one number (boards have at most 45 positions)
const pack = (from: number, to: number) => from * 64 + to;

interface Geometry {
  rays: number[][][];
  straight: number[][];
  diagonal: number[][];
  doubleDiagonal: number[][];
  knight: number[][];
}

const geometryCache = new Map<string, Geometry>();

function getGeometry(rows: number, cols: number): Geometry {
  const key = `${rows}x${cols}`;
  const cached = geometryCache.get(key);
  if (cached) return cached;

  const cells = Array.from({ length: rows * cols }, (_, i) => i);
  const at = (index: number, dr: number, dc: number): number => {
    const row = Math.floor(index / cols) + dr;
    const col = (index % cols) + dc;
    return row >= 0 && row < rows && col >= 0 && col < cols ? row * cols + col : -1;
  };
  const jumps = (steps: number[][]) =>
    cells.map(i => steps.map(([dr, dc]) => at(i, dr, dc)).filter(to => to >= 0));
  const straightSteps = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  const diagonalSteps = [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];

  const geometry: Geometry = {
    rays: cells.map(i =>
      straightSteps.map(([dr, dc]) => {
        const ray: number[] = [];
        for (let to = at(i, dr, dc); to >= 0; to = at(to, dr, dc)) ray.push(to);
        return ray;
      })
    ),
    straight: jumps(straightSteps),
    diagonal: jumps(diagonalSteps),
    doubleDiagonal: jumps(diagonalSteps.map(([r, c]) => [r * 2, c * 2])),
    knight: jumps(
      diagonalSteps.flatMap(([r, c]) => [
        [r * 2, c],
        [r, c * 2],
      ])
    ),
  };
  geometryCache.set(key, geometry);
  return geometry;
}

/** A position as the player to move can see it, with the search that runs on it */
class Position {
  readonly cells: number[];
  private readonly cols: number;
  private readonly isClassic: boolean;
  private readonly geometry: Geometry;
  private readonly values: number[];
  /** What a piece of each faction is worth to the side the search plays for */
  private readonly weights: number[];
  /** The faction two computers have teamed up against, or -1 */
  private readonly target: number;
  /** Factions in the order they play */
  private readonly order: number[];
  private readonly worth: number[];
  private readonly pieceCount: number[];
  private readonly hiddenCount: number;
  /** Pieces each faction has captured, in the match and in the line being looked at */
  private readonly captured: number[];
  /** The faction the search plays for */
  private readonly self: number;
  /** Positions looked at so far, and where to give up on the current depth */
  nodes = 0;
  nodeLimit = Infinity;
  isPastDeadline?: () => boolean;

  constructor(
    match: Match,
    factionId: string,
    targetFactionId: string | null,
    private readonly isSharp: boolean
  ) {
    const { rows, cols } = match.mode.gridDimensions;
    const factionIds = match.factions.map(f => f.id);
    this.cols = cols;
    this.isClassic = match.mode.id === 'classic';
    this.geometry = getGeometry(rows, cols);
    this.values = this.isClassic ? CLASSIC_VALUES : THREE_KINGDOMS_VALUES;
    this.self = factionIds.indexOf(factionId);
    this.target = targetFactionId === null ? -1 : factionIds.indexOf(targetFactionId);
    const rivalWeight = match.mode.playerCount > 2 ? THREE_PLAYER_RIVAL_WEIGHT : 1;
    this.weights = factionIds.map((_, f) => {
      if (f === this.self) return 1;
      if (this.target < 0) return -rivalWeight;
      return f === this.target ? -TARGET_WEIGHT : PARTNER_WEIGHT;
    });
    this.order = Object.keys(match.playerFactionMap)
      .map(player => match.playerFactionMap[Number(player)])
      .filter((id): id is string => id !== null && match.activeFactions.includes(id))
      .map(id => factionIds.indexOf(id));
    this.worth = factionIds.map(() => 0);
    this.pieceCount = factionIds.map(() => 0);
    this.captured = factionIds.map(id => match.capturedByFaction[id].length);

    let hidden = 0;
    this.cells = match.board.map(piece => {
      if (piece === null) return EMPTY;
      const faction = factionIds.indexOf(piece.factionId);
      const type = TYPES.indexOf(piece.type);
      // What each side has left is public: it is the full set minus what was taken
      this.worth[faction] += this.values[type];
      this.pieceCount[faction] += 1;
      if (!piece.isRevealed) {
        hidden += 1;
        return HIDDEN;
      }
      return FIRST_PIECE + faction * TYPE_COUNT + type;
    });
    this.hiddenCount = hidden;
  }

  isOutOfBudget(): boolean {
    return this.nodes > this.nodeLimit || !!this.isPastDeadline?.();
  }

  score(): number {
    let score = 0;
    for (let f = 0; f < this.worth.length; f++) score += this.worth[f] * this.weights[f];
    if (!this.isSharp) return score;

    let bestRival = 0;
    for (const f of this.order) {
      if (this.isOnOurSide(f) || this.pieceCount[f] === 0) continue;
      bestRival = Math.max(bestRival, this.captured[f]);
    }
    return score + (this.captured[this.self] - bestRival) * CAPTURE_LEAD_WEIGHT;
  }

  /** Small extra for having more places to go than the others */
  private mobility(): number {
    let total = 0;
    for (const f of this.order) {
      for (const move of this.moves(f, true)) {
        total += this.weights[f] * (this.cells[move % 64] === EMPTY ? 1 : 2);
      }
    }
    return total * MOBILITY_WEIGHT;
  }

  /** Does this faction play for the same goal as the side the search plays for? */
  private isOnOurSide(faction: number): boolean {
    return faction === this.self || (this.target >= 0 && faction !== this.target);
  }

  next(faction: number): number {
    let i = this.order.indexOf(faction);
    do {
      i = (i + 1) % this.order.length;
    } while (this.pieceCount[this.order[i]] === 0);
    return this.order[i];
  }

  /** Play a move; returns the cell that was there, to hand back to `undo` */
  play(move: number): number {
    const from = Math.floor(move / 64);
    const to = move % 64;
    const target = this.cells[to];
    this.cells[to] = this.cells[from];
    this.cells[from] = EMPTY;
    if (target !== EMPTY) {
      this.addPiece(target, -1);
      this.captured[factionOf(this.cells[to])] += 1;
    }
    return target;
  }

  undo(move: number, target: number): void {
    const from = Math.floor(move / 64);
    const to = move % 64;
    this.cells[from] = this.cells[to];
    this.cells[to] = target;
    if (target !== EMPTY) {
      this.addPiece(target, 1);
      this.captured[factionOf(this.cells[from])] -= 1;
    }
  }

  private addPiece(cell: number, sign: number): void {
    const faction = factionOf(cell);
    this.worth[faction] += sign * this.values[typeOf(cell)];
    this.pieceCount[faction] += sign;
  }

  private canCapture(attacker: number, target: number): boolean {
    if (target < FIRST_PIECE || factionOf(target) === factionOf(attacker)) return false;
    if (!this.isClassic) return true;
    const a = typeOf(attacker);
    const t = typeOf(target);
    if (a === CANNON) return true;
    if (a === KING) return t !== TYPE_COUNT - 1;
    if (a === TYPE_COUNT - 1 && t === KING) return true;
    return a <= t; // TYPES runs from the highest rank to the lowest
  }

  /** Legal moves of a faction, captures first. `quiet` also lists moves to empty positions. */
  moves(faction: number, quiet: boolean): number[] {
    const { cells, geometry } = this;
    const captures: number[] = [];
    const steps: number[] = [];
    const visit = (from: number, to: number) => {
      const target = cells[to];
      if (target === EMPTY) {
        if (quiet) steps.push(pack(from, to));
      } else if (this.canCapture(cells[from], target)) {
        captures.push(pack(from, to));
      }
    };

    for (let from = 0; from < cells.length; from++) {
      const cell = cells[from];
      if (cell < FIRST_PIECE || factionOf(cell) !== faction) continue;
      const type = typeOf(cell);

      if (type === CANNON) {
        this.cannonMoves(from, quiet, captures, steps);
      } else if (this.isClassic) {
        geometry.straight[from].forEach(to => visit(from, to));
      } else if (type === KING || type === ROOK) {
        for (const ray of geometry.rays[from]) {
          for (const to of ray) {
            visit(from, to);
            if (cells[to] !== EMPTY) break;
          }
        }
      } else {
        const targets =
          type === MINISTER
            ? geometry.doubleDiagonal
            : type === HORSE
              ? geometry.knight
              : type === GUARD
                ? geometry.diagonal
                : geometry.straight;
        targets[from].forEach(to => visit(from, to));
      }
    }

    captures.sort((a, b) => this.valueAt(b % 64) - this.valueAt(a % 64));
    return captures.concat(steps);
  }

  private valueAt(index: number): number {
    return this.values[typeOf(this.cells[index])];
  }

  private cannonMoves(from: number, quiet: boolean, captures: number[], steps: number[]): void {
    const { cells } = this;
    for (const ray of this.geometry.rays[from]) {
      let screens = 0;
      for (let i = 0; i < ray.length; i++) {
        const to = ray[i];
        if (cells[to] === EMPTY) {
          const isReachable = screens === 0 && (i === 0 || !this.isClassic);
          if (quiet && isReachable) steps.push(pack(from, to));
          continue;
        }
        if (screens === 1) {
          if (this.canCapture(cells[from], cells[to])) captures.push(pack(from, to));
          break;
        }
        screens = 1;
      }
    }
  }

  /** WIN_SCORE when no opponent is left, -WIN_SCORE when the computer is out, 0 otherwise */
  private decided(): number {
    if (this.pieceCount[this.self] === 0) return -WIN_SCORE;
    return this.order.every(f => this.isOnOurSide(f) || this.pieceCount[f] === 0) ? WIN_SCORE : 0;
  }

  /** How much closing in on weaker pieces matters */
  chase = 1;

  /** Small extra for pieces that press on enemies they can take without being taken back */
  pressure(): number {
    const { cells, cols, values } = this;
    const pieces: number[] = [];
    for (let i = 0; i < cells.length; i++) if (cells[i] >= FIRST_PIECE) pieces.push(i);
    // While the board is crowded, captures matter more than closing in
    if (pieces.length > PRESSURE_MAX_PIECES) return 0;
    const lead = this.score();
    let total = 0;
    for (const a of pieces) {
      if (factionOf(cells[a]) !== this.self) continue;
      for (const b of pieces) {
        if (this.isOnOurSide(factionOf(cells[b]))) continue;
        const distance =
          Math.abs(Math.floor(a / cols) - Math.floor(b / cols)) + Math.abs((a % cols) - (b % cols));
        if (this.isClassic) {
          const hunts = this.canCapture(cells[a], cells[b]);
          const hunted = this.canCapture(cells[b], cells[a]);
          if (hunts && !hunted) total += values[typeOf(cells[b])] / (distance + 1);
          if (hunted && !hunts) total -= values[typeOf(cells[a])] / (distance + 1);
        } else {
          // No ranks: being close favours whoever has more to trade
          total += Math.sign(lead) / (distance + 1);
        }
      }
    }
    return total * 0.08 * this.chase;
  }

  /** Follow captures only; anyone may also decline */
  captureSearch(
    faction: number,
    depth: number,
    alpha: number,
    beta: number,
    ply: number,
    isAfterDecline = false
  ): number {
    this.nodes += 1;
    const decided = this.decided();
    if (decided !== 0) return decided - Math.sign(decided) * ply;

    let best = this.score();
    if (depth === 0) return best;
    const isSelf = this.isOnOurSide(faction);
    if (isSelf) alpha = Math.max(alpha, best);
    else beta = Math.min(beta, best);
    const next = this.next(faction);

    for (const move of this.moves(faction, false)) {
      if (alpha >= beta) break;
      const target = this.play(move);
      const score = this.captureSearch(
        this.nextAlive(faction, next),
        depth - 1,
        alpha,
        beta,
        ply + 1
      );
      this.undo(move, target);
      if (isSelf ? score > best : score < best) best = score;
      if (isSelf) alpha = Math.max(alpha, best);
      else beta = Math.min(beta, best);
    }

    // One rival declining does not stop the other one
    const isOtherRivalNext = this.isSharp && !isSelf && !this.isOnOurSide(next);
    if (isOtherRivalNext && !isAfterDecline && alpha < beta) {
      best = Math.min(best, this.captureSearch(next, depth - 1, alpha, beta, ply, true));
    }
    return best;
  }

  /** `next` was worked out before the move; look again if that faction was just knocked out */
  private nextAlive(faction: number, next: number): number {
    return this.pieceCount[next] === 0 ? this.next(faction) : next;
  }

  search(
    faction: number,
    depth: number,
    captureDepth: number,
    alpha: number,
    beta: number,
    ply: number
  ): number {
    if (depth === 0) {
      const score = this.captureSearch(faction, captureDepth, alpha, beta, ply);
      if (Math.abs(score) > WIN_SCORE / 2) return score;
      return score + this.pressure() + (this.isSharp ? this.mobility() : 0);
    }
    this.nodes += 1;
    if (this.isOutOfBudget()) return 0; // The caller throws this depth away
    const decided = this.decided();
    if (decided !== 0) return decided - Math.sign(decided) * ply;

    const isSelf = this.isOnOurSide(faction);
    const next = this.next(faction);
    let best = isSelf ? -Infinity : Infinity;
    const take = (score: number) => {
      if (isSelf ? score > best : score < best) best = score;
      if (isSelf) alpha = Math.max(alpha, best);
      else beta = Math.min(beta, best);
    };

    for (const move of this.moves(faction, true)) {
      const target = this.play(move);
      const score = this.search(
        this.nextAlive(faction, next),
        depth - 1,
        captureDepth,
        alpha,
        beta,
        ply + 1
      );
      this.undo(move, target);
      take(score);
      if (alpha >= beta) return best;
    }
    // Flipping elsewhere leaves this position as it is; with nothing to play the turn passes too
    if (this.hiddenCount > 0 || !Number.isFinite(best)) {
      take(this.search(next, depth - 1, captureDepth, alpha, beta, ply + 1));
    }
    return best;
  }
}

/** The kinds of piece that are face down among `board`, with how many of each */
function hiddenPool(match: Match, board: Board): { cell: number; count: number }[] {
  const factionIds = match.factions.map(f => f.id);
  const counts = new Map<number, number>();
  board.forEach(piece => {
    if (!piece || piece.isRevealed) return;
    const cell =
      FIRST_PIECE + factionIds.indexOf(piece.factionId) * TYPE_COUNT + TYPES.indexOf(piece.type);
    counts.set(cell, (counts.get(cell) ?? 0) + 1);
  });
  // Sorted, so the order of hidden pieces on the board cannot leak into the sums
  return [...counts].sort((a, b) => a[0] - b[0]).map(([cell, count]) => ({ cell, count }));
}

export interface ComputerOptions {
  /** Boards from the last few turns, so the computer does not walk back and forth */
  recentBoards?: Board[];
  random?: () => number;
  /** Side that the other computers team up against; left out when everyone plays alone */
  targetFactionId?: string | null;
  /** Cheat mode only: know what every face-down piece is */
  peeks?: boolean;
  /** Answer true once thinking has taken long enough */
  isPastDeadline?: () => boolean;
}

/** Choose an action for the player whose turn it is */
export function chooseComputerAction(
  match: Match,
  level: ComputerLevel,
  {
    recentBoards = [],
    random = Math.random,
    targetFactionId = null,
    peeks = false,
    isPastDeadline = () => false,
  }: ComputerOptions = {}
): Action {
  const legal = getLegalMoves(match);
  const factionId = match.playerFactionMap[match.currentPlayerIndex];
  if (factionId === null) {
    // No side yet: every face-down piece is equally good
    return { type: 'flip', pieceIndex: legal.flips[Math.floor(random() * legal.flips.length)] };
  }

  const isSharp = level === 'hard' && match.mode.playerCount > 2;
  const settings = isSharp ? SHARP_LEVEL : LEVELS[level];
  // Teaming up only makes sense while the target and a partner are both still playing
  const canTeamUp = targetFactionId !== null && match.activeFactions.length > 2;
  const target = canTeamUp && random() < TEAM_CHANCE ? targetFactionId : null;
  const position = new Position(match, factionId, target, isSharp);
  const self = match.factions.findIndex(f => f.id === factionId);
  const isCounted = match.mode.ruleSet.mostCapturesWin;
  const countRun = 1 - (match.movesWithoutCapture ?? DRAW_COUNTER_START) / DRAW_COUNTER_START;
  // Where captures decide nothing, a long wait only ends in a draw: close in, flip, and play well
  const haste = isCounted ? 0 : countRun;
  position.chase = 1 + MAX_CHASE * haste;
  const noise = settings.noise * (1 - haste);
  const seenBoards = new Set(recentBoards.map(boardKey));

  const candidates = [...legal.captures, ...legal.moves].map(({ fromIndex, toIndex }) => ({
    fromIndex,
    toIndex,
    isCapture: match.board[toIndex] !== null,
    isUrgent: isRival(match.board[toIndex], target),
    score: 0,
    isRepeat: seenBoards.has(boardKeyAfter(match.board, fromIndex, toIndex)),
  }));

  /** What flips are worth. Always worked out in full; there are few enough of them. */
  const judgeFlips = (): { pieceIndex: number; score: number }[] => {
    position.nodeLimit = Infinity;
    position.isPastDeadline = undefined;
    const scoreAs = (pieceIndex: number, cell: number, judge: (next: number) => number) => {
      position.cells[pieceIndex] = cell;
      const score = judge(position.next(self));
      position.cells[pieceIndex] = HIDDEN;
      return score;
    };

    if (peeks) {
      // Knowing the piece, look further: what the others do with it, and what follows
      return legal.flips.map(pieceIndex => {
        const { cell } = hiddenPool(match, [match.board[pieceIndex]])[0];
        const score = scoreAs(pieceIndex, cell, next =>
          position.search(next, 2, 2, -Infinity, Infinity, 1)
        );
        return { pieceIndex, score: score + PEEKED_FLIP_BONUS };
      });
    }

    const pool = hiddenPool(match, match.board);
    const captureDepth = Math.min(2, settings.captureDepth);
    const judge = (next: number) =>
      isSharp
        ? position.search(next, 1, settings.captureDepth, -Infinity, Infinity, 1)
        : position.captureSearch(next, captureDepth, -Infinity, Infinity, 1);
    return shuffle(legal.flips, random)
      .slice(0, MAX_FLIPS)
      .map(pieceIndex => {
        const total = pool.reduce(
          (sum, { cell, count }) => sum + scoreAs(pieceIndex, cell, judge) * count,
          0
        );
        const bonus = isSharp ? SHARP_FLIP_BONUS : FLIP_BONUS;
        return { pieceIndex, score: total / legal.flips.length + bonus };
      });
  };
  // Hard spends more on flips, so it does them first and searches moves in the time left
  const flips = isSharp ? judgeFlips() : null;

  // Look one turn deeper at a time, best move first, until the budget is used.
  // Depth 0 only follows captures, which never checks the budget, so it always finishes.
  position.nodes = 0;
  position.nodeLimit = settings.nodeBudget;
  position.isPastDeadline = isPastDeadline;
  for (let depth = 0; depth <= settings.maxDepth; depth++) {
    const scores: number[] = [];
    let alpha = -Infinity;
    for (const candidate of candidates) {
      const move = pack(candidate.fromIndex, candidate.toIndex);
      const target = position.play(move);
      const score = position.search(
        position.next(self),
        depth,
        settings.captureDepth,
        // Leave room for the noise and repeat penalty added below
        alpha - settings.noise - REPEAT_PENALTY,
        Infinity,
        1
      );
      position.undo(move, target);
      if (depth > 0 && position.isOutOfBudget()) break;
      scores.push(score);
      alpha = Math.max(alpha, score);
    }
    if (depth > 0 && position.isOutOfBudget()) break; // Keep the scores of the last finished depth
    candidates.forEach((candidate, i) => (candidate.score = scores[i]));
    candidates.sort((a, b) => b.score - a.score);
  }

  // With captures about to be counted, a risky exchange beats another quiet turn
  const captureUrge = isCounted ? MAX_CAPTURE_URGE * countRun : 0;

  let best: Action | null = null;
  let bestScore = -Infinity;
  const consider = (action: Action, score: number) => {
    const noisy = score + random() * noise;
    if (noisy > bestScore) {
      bestScore = noisy;
      best = action;
    }
  };

  candidates.forEach(({ fromIndex, toIndex, isCapture, isUrgent, score, isRepeat }) =>
    consider(
      { type: isCapture ? 'capture' : 'move', fromIndex, toIndex },
      score - (isRepeat ? REPEAT_PENALTY : 0) + (isUrgent ? captureUrge : 0)
    )
  );

  (flips ?? judgeFlips()).forEach(({ pieceIndex, score }) =>
    consider({ type: 'flip', pieceIndex }, score + MAX_FLIP_URGE * haste)
  );
  return best!;
}

/** Is this a piece worth hurrying for? A partner's is not. */
const isRival = (piece: Piece | null, target: string | null) =>
  piece !== null && (target === null || piece.factionId === target);

function shuffle<T>(list: T[], random: () => number): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Repeating a position only runs the count down */
const REPEAT_PENALTY = 1.5;
/** Extra worth of a capture just before captures are counted */
const MAX_CAPTURE_URGE = 6;
/** Extra weight of closing in, and extra worth of a flip, just before the count ends in a draw */
const MAX_CHASE = 10;
const MAX_FLIP_URGE = 8;
/** New pieces open the game up */
const FLIP_BONUS = 0.3;
/** Turning a piece over helps two rivals and only one self */
const SHARP_FLIP_BONUS = -1.5;
/** Whoever peeks can wait for a flip that is worth it */
const PEEKED_FLIP_BONUS = -1;

const boardKey = (board: Board): string =>
  board.map(p => (p === null ? '.' : p.isRevealed ? p.id : '?')).join();

function boardKeyAfter(board: Board, fromIndex: number, toIndex: number): string {
  const after = [...board];
  after[toIndex] = board[fromIndex];
  after[fromIndex] = null;
  return boardKey(after);
}

/** Exposed for tests: the search must agree with the rules on what is legal */
export function listSearchMoves(match: Match): { fromIndex: number; toIndex: number }[] {
  const factionId = match.activeFactions[match.currentFactionIndex];
  const self = match.factions.findIndex(f => f.id === factionId);
  return new Position(match, factionId, null, false)
    .moves(self, true)
    .map(move => ({ fromIndex: Math.floor(move / 64), toIndex: move % 64 }));
}
