/**
 * Rules of Chinese chess for two or three sides
 * Pure TypeScript - NO React dependencies
 *
 * Three sides: a general is never taken, it has to be mated. Whoever cannot make a legal move on
 * their own turn is out, and their pieces join the side that gave check.
 */

import type { GameEngine, GameResult } from '../types';
import { FILES, Geometry, ROWS, getGeometry, toIndex } from './geometry';

/** Numbers stand for the kinds of piece, to keep states small and the computer quick */
export const GENERAL = 0;
export const GUARD = 1;
export const ELEPHANT = 2;
export const HORSE = 3;
export const CHARIOT = 4;
export const CANNON = 5;
export const SOLDIER = 6;
export const KINDS = 7;
const MOST_SIDES = 3;

export const EMPTY = 0;

/** `home` is the side a piece set out from: it tells a soldier which way is forward */
export const toCell = (owner: number, home: number, kind: number): number =>
  1 + (owner * MOST_SIDES + home) * KINDS + kind;
export const kindOf = (cell: number): number => (cell - 1) % KINDS;
export const homeOf = (cell: number): number => Math.floor((cell - 1) / KINDS) % MOST_SIDES;
export const ownerOf = (cell: number): number => Math.floor((cell - 1) / (KINDS * MOST_SIDES));

/** Turns without a capture after which nobody wins */
export const QUIET_LIMIT = 120;
/** A position that comes up this often ends the game */
const MOST_REPEATS = 3;

export interface XiangqiState {
  sides: number;
  board: number[];
  turn: number;
  out: boolean[];
  /** Turns since the last capture */
  quiet: number;
  /** Every position since the last capture, as a number each */
  seen: number[];
  /** Who was just mated, and who got their pieces; kept until the next turn */
  fallen: { side: number; heir: number }[];
  /** What each side has captured, in the colours it had then */
  taken: number[][];
  result: GameResult | null;
}

export interface XiangqiAction {
  from: number;
  to: number;
}

const BACK_ROW = [CHARIOT, HORSE, ELEPHANT, GUARD, GENERAL, GUARD, ELEPHANT, HORSE, CHARIOT];

export function setUp(sides: number): number[] {
  const board = new Array<number>(sides * ROWS * FILES).fill(EMPTY);
  for (let side = 0; side < sides; side++) {
    const put = (row: number, file: number, kind: number) => {
      board[toIndex(side, row, file)] = toCell(side, side, kind);
    };
    BACK_ROW.forEach((kind, file) => put(0, file, kind));
    [1, 7].forEach(file => put(2, file, CANNON));
    [0, 2, 4, 6, 8].forEach(file => put(3, file, SOLDIER));
  }
  return board;
}

/** Where a piece could go if its own general were in no danger. Generals are never taken. */
export function reachOf(geometry: Geometry, board: number[], from: number): number[] {
  const cell = board[from];
  const owner = ownerOf(cell);
  const kind = kindOf(cell);
  const isOpen = (to: number) =>
    board[to] === EMPTY || (ownerOf(board[to]) !== owner && kindOf(board[to]) !== GENERAL);

  if (kind === CHARIOT || kind === CANNON) {
    const found: number[] = [];
    for (const { points, from: first } of geometry.rays[from]) {
      let screens = 0;
      for (let i = 0; i < points.length; i++) {
        const to = points[i];
        if (board[to] === EMPTY) {
          if (screens === 0 && i >= first) found.push(to);
          continue;
        }
        screens += 1;
        if (screens < (kind === CHARIOT ? 1 : 2)) continue;
        if (i >= first && isOpen(to)) found.push(to);
        break;
      }
    }
    return found;
  }
  if (kind === HORSE || kind === ELEPHANT) {
    return (kind === HORSE ? geometry.horse : geometry.elephant)[from]
      .filter(({ leg, to }) => board[leg] === EMPTY && isOpen(to))
      .map(({ to }) => to);
  }
  const steps =
    kind === GENERAL
      ? geometry.general[from]
      : kind === GUARD
        ? geometry.guard[from]
        : geometry.soldier[homeOf(cell)][from];
  return steps.filter(isOpen);
}

/** Every point from which another side attacks `point`, a general looking down a file included */
export function attackersOf(
  geometry: Geometry,
  board: number[],
  point: number,
  owner: number
): number[] {
  const found: number[] = [];
  const isRival = (at: number) => board[at] !== EMPTY && ownerOf(board[at]) !== owner;

  for (const { points, from } of geometry.rays[point]) {
    let screens = 0;
    for (let i = 0; i < points.length && screens < 2; i++) {
      const at = points[i];
      if (board[at] === EMPTY) continue;
      const kind = kindOf(board[at]);
      const hits = screens === 0 ? kind === CHARIOT || kind === GENERAL : kind === CANNON;
      if (hits && i >= from && isRival(at)) found.push(at);
      screens += 1;
    }
  }
  for (const { leg, to } of geometry.horseInto[point]) {
    if (board[leg] === EMPTY && isRival(to) && kindOf(board[to]) === HORSE) found.push(to);
  }
  for (let home = 0; home < geometry.sides; home++) {
    for (const at of geometry.soldierInto[home][point]) {
      if (isRival(at) && kindOf(board[at]) === SOLDIER && homeOf(board[at]) === home) {
        found.push(at);
      }
    }
  }
  return found;
}

/** A general never leaves its palace, so only nine points have to be looked at */
export function findGeneral(board: number[], side: number): number {
  const cell = toCell(side, side, GENERAL);
  return board.indexOf(cell, toIndex(side, 0, 0));
}

/** The pieces that give check to a side right now */
export function checkersOf({ sides, board }: XiangqiState, side: number): number[] {
  return attackersOf(getGeometry(sides), board, findGeneral(board, side), side);
}

function moved(board: number[], { from, to }: XiangqiAction): number[] {
  const next = [...board];
  next[to] = next[from];
  next[from] = EMPTY;
  return next;
}

/** Moves of the piece on a point that do not leave the own general in check */
function safeSteps(geometry: Geometry, board: number[], from: number): XiangqiAction[] {
  const cell = board[from];
  const side = ownerOf(cell);
  const isGeneral = kindOf(cell) === GENERAL;
  const general = isGeneral ? from : findGeneral(board, side);
  return reachOf(geometry, board, from).flatMap(to => {
    const after = moved(board, { from, to });
    const isSafe = attackersOf(geometry, after, isGeneral ? to : general, side).length === 0;
    return isSafe ? [{ from, to }] : [];
  });
}

const placesOf = (board: number[], side: number): number[] =>
  board.flatMap((cell, at) => (cell !== EMPTY && ownerOf(cell) === side ? [at] : []));

function safeActions({ sides, board }: XiangqiState, side: number): XiangqiAction[] {
  const geometry = getGeometry(sides);
  return placesOf(board, side).flatMap(from => safeSteps(geometry, board, from));
}

function canMove({ sides, board }: XiangqiState, side: number): boolean {
  const geometry = getGeometry(sides);
  return placesOf(board, side).some(from => safeSteps(geometry, board, from).length > 0);
}

/** One number per position and side to move (FNV-1a) */
export function fingerprint(board: number[], turn: number): number {
  let hash = 0x811c9dc5 ^ turn;
  for (let i = 0; i < board.length; i++) hash = Math.imul(hash ^ board[i], 0x01000193);
  return hash >>> 0;
}

const countSeen = (seen: number[], print: number): number =>
  seen.reduce((count, other) => (other === print ? count + 1 : count), 0);

export function nextSide({ sides, out }: { sides: number; out: boolean[] }, side: number): number {
  let next = side;
  do next = (next + 1) % sides;
  while (out[next]);
  return next;
}

/** Checking for ever is not a way out of a lost game: such a move may not repeat a position */
function isEndlessCheck(state: XiangqiState, action: XiangqiAction): boolean {
  if (state.board[action.to] !== EMPTY) return false;
  const board = moved(state.board, action);
  const print = fingerprint(board, nextSide(state, state.turn));
  if (countSeen(state.seen, print) < MOST_REPEATS - 1) return false;
  return state.out.some(
    (isOut, side) =>
      !isOut &&
      side !== state.turn &&
      checkersOf({ ...state, board }, side).some(at => ownerOf(board[at]) === state.turn)
  );
}

function legalActions(state: XiangqiState, player: number): XiangqiAction[] {
  if (state.result || player !== state.turn) return [];
  const actions = safeActions(state, player);
  const allowed = actions.filter(action => !isEndlessCheck(state, action));
  return allowed.length > 0 ? allowed : actions;
}

/** The first side after `side` that gives check; without a check, whoever moved last */
function heirOf(state: XiangqiState, side: number, mover: number): number {
  const givers = checkersOf(state, side).map(at => ownerOf(state.board[at]));
  for (let next = nextSide(state, side); next !== side; next = nextSide(state, next)) {
    if (givers.includes(next)) return next;
  }
  return mover;
}

function handOver(board: number[], side: number, heir: number): number[] {
  return board.map(cell => {
    if (cell === EMPTY || ownerOf(cell) !== side) return cell;
    return kindOf(cell) === GENERAL ? EMPTY : toCell(heir, homeOf(cell), kindOf(cell));
  });
}

/** Same answer as looking it up in `legalActions`, without working all of them out */
function isLegal(state: XiangqiState, player: number, action: XiangqiAction): boolean {
  const { board, sides, turn, result } = state;
  const cell = board[action.from];
  if (result || player !== turn || !cell || ownerOf(cell) !== player) return false;
  const isSafe = safeSteps(getGeometry(sides), board, action.from).some(
    ({ to }) => to === action.to
  );
  if (!isSafe || !isEndlessCheck(state, action)) return isSafe;
  return legalActions(state, player).some(
    ({ from, to }) => from === action.from && to === action.to
  );
}

function apply(state: XiangqiState, player: number, action: XiangqiAction): XiangqiState {
  if (!isLegal(state, player, action)) throw new Error('Not a legal move');

  const captured = state.board[action.to];
  const isCapture = captured !== EMPTY;
  const next: XiangqiState = {
    ...state,
    board: moved(state.board, action),
    turn: nextSide(state, player),
    out: [...state.out],
    quiet: isCapture ? 0 : state.quiet + 1,
    seen: isCapture ? [] : [...state.seen],
    fallen: [],
    taken: isCapture
      ? state.taken.map((cells, side) => (side === player ? [...cells, captured] : cells))
      : state.taken,
  };

  // Whoever cannot move is out; that can bring down the next side as well
  while (!canMove(next, next.turn)) {
    const side = next.turn;
    const isMate = checkersOf(next, side).length > 0;
    const heir = heirOf(next, side, player);
    next.board = handOver(next.board, side, heir);
    next.turn = nextSide(next, side);
    next.out[side] = true;
    next.quiet = 0;
    next.seen = [];
    next.fallen.push({ side, heir });
    if (next.out.filter(isOut => !isOut).length === 1) {
      next.result = { winner: next.turn, reason: isMate ? '將死' : '對手無路可走' };
      return next;
    }
  }

  const print = fingerprint(next.board, next.turn);
  next.seen.push(print);
  if (countSeen(next.seen, print) >= MOST_REPEATS) {
    next.result = { winner: null, reason: '同樣的局面第三次' };
  } else if (next.quiet >= QUIET_LIMIT) {
    next.result = { winner: null, reason: '太久沒吃子' };
  }
  return next;
}

export const engine: GameEngine<XiangqiState, XiangqiAction> = {
  start: sides => {
    const board = setUp(sides);
    return {
      sides,
      board,
      turn: 0,
      out: new Array<boolean>(sides).fill(false),
      quiet: 0,
      seen: [fingerprint(board, 0)],
      fallen: [],
      taken: Array.from({ length: sides }, () => []),
      result: null,
    };
  },
  playersToAct: state => (state.result ? [] : [state.turn]),
  legalActions,
  apply,
  result: state => state.result,
  isOut: (state, player) => state.out[player],
  viewFor: state => state,
  revealed: () => false,
};
