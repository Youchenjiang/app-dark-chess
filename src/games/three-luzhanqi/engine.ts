/**
 * Army chess for three: the rules, as plain functions
 */

import { GameEngine, GameResult } from '../types';
import { layoutOffers } from './layouts';
import {
  ARMY_SIZE,
  GROUND,
  NODES,
  RAIL_RUNS,
  RAIL_STEPS,
  ROAD_STEPS,
  SIDES,
  SLOT_SPOTS,
  isBase,
  isCamp,
} from './map';
import { COMMANDER, FLAG, Outcome, SAPPER, UNKNOWN, canMove, clash, isLayoutLegal } from './pieces';

/** So many actions in a row without a clash, and the pieces taken are counted */
export const QUIET_LIMIT = 60;

export const NOBODY = -1;

/**
 * A piece is known by the place it was set up in: side * 25 + slot. Anybody who watched the game
 * knows that much of every piece, so these numbers give nothing away. What it is stands apart, in
 * `armies`, where a viewer finds only question marks.
 */
export interface ArmyState {
  /** Setups to choose from, per side; emptied once chosen */
  offers: string[][];
  /** What stood in each slot, per side; empty while that side is still setting up */
  armies: string[];
  /** The piece on each point, or NOBODY */
  board: number[];
  /** Side to play once everybody is set up */
  turn: number;
  out: boolean[];
  /** Pieces each side has taken in clashes */
  taken: number[];
  /** Actions since the last clash */
  quiet: number;
  /** Every clash so far, as everybody saw it: attacker, defender, and who was left */
  clashes: [number, number, Outcome][];
  last: LastMove | null;
  end: GameResult | null;
}

export interface LastMove {
  player: number;
  from: number;
  to: number;
  piece: number;
  /** The piece that was attacked, if any, and what was left */
  met: { piece: number; outcome: Outcome } | null;
  /** Sides that fell with this move */
  fell: number[];
}

export type ArmyAction =
  | { type: 'setup'; layout: string }
  | { type: 'move'; from: number; to: number };

export const sideOf = (piece: number) => Math.floor(piece / ARMY_SIZE);
export const slotOf = (piece: number) => piece % ARMY_SIZE;
export const kindOf = (state: Pick<ArmyState, 'armies'>, piece: number) =>
  state.armies[sideOf(piece)][slotOf(piece)] ?? UNKNOWN;
/** Where a piece was set up */
export const homeOf = (piece: number) => sideOf(piece) * GROUND + SLOT_SPOTS[slotOf(piece)];

export const isPreparing = (state: ArmyState) => state.armies.some(army => army === '');

/** Every point a piece on `from` can go to, if it is of a kind that moves */
export function reachFrom(board: number[], from: number, isSapper: boolean): number[] {
  if (isBase(from)) return [];
  const side = sideOf(board[from]);
  const reached: number[] = [];
  const add = (to: number) => {
    if (!reached.includes(to)) reached.push(to);
  };
  const canStop = (to: number) =>
    board[to] === NOBODY || (sideOf(board[to]) !== side && !isCamp(to));

  for (const to of ROAD_STEPS[from]) if (canStop(to)) add(to);

  if (isSapper) {
    const seen = [from];
    for (let i = 0; i < seen.length; i++) {
      for (const to of RAIL_STEPS[seen[i]]) {
        if (seen.includes(to) || reached.includes(to) || !canStop(to)) continue;
        add(to);
        if (board[to] === NOBODY) seen.push(to);
      }
    }
    return reached;
  }

  for (const run of RAIL_RUNS[from]) {
    for (const to of run) {
      if (canStop(to)) add(to);
      if (board[to] !== NOBODY) break;
    }
  }
  return reached;
}

/** All moves of one side whose pieces are known */
export function movesOf(state: Pick<ArmyState, 'armies' | 'board'>, side: number): ArmyAction[] {
  const moves: ArmyAction[] = [];
  state.board.forEach((piece, from) => {
    if (piece === NOBODY || sideOf(piece) !== side) return;
    const kind = kindOf(state, piece);
    if (!canMove(kind)) return;
    for (const to of reachFrom(state.board, from, kind === SAPPER)) {
      moves.push({ type: 'move', from, to });
    }
  });
  return moves;
}

const countIn = (state: ArmyState) => state.out.filter(isOut => !isOut).length;

/** A side leaves the game and takes its pieces off the board */
function fall(state: ArmyState, side: number): void {
  state.out[side] = true;
  state.last!.fell.push(side);
  state.board = state.board.map(piece => (sideOf(piece) === side ? NOBODY : piece));
}

/** Give the turn to the next side that can move; whoever cannot is out */
function passTurn(state: ArmyState): void {
  let side = state.turn;
  while (countIn(state) > 1) {
    side = (side + 1) % SIDES;
    if (state.out[side]) continue;
    if (movesOf(state, side).length > 0) {
      state.turn = side;
      return;
    }
    fall(state, side);
  }
  state.end = { winner: state.out.indexOf(false), reason: '其他軍隊都倒了' };
}

/** Too long without a clash: whoever took most wins */
function countTaken(state: ArmyState): void {
  const inGame = state.out.flatMap((isOut, side) => (isOut ? [] : [side]));
  const most = Math.max(...inGame.map(side => state.taken[side]));
  const leaders = inGame.filter(side => state.taken[side] === most);
  state.end =
    leaders.length === 1
      ? { winner: leaders[0], reason: '太久沒交戰，吃最多的贏' }
      : { winner: null, reason: '太久沒交戰，吃得一樣多' };
}

function setUp(state: ArmyState, player: number, layout: string): ArmyState {
  if (!isLayoutLegal(layout)) throw new Error('This setup is not allowed');
  const replace = <T>(list: T[], value: T) => list.map((old, i) => (i === player ? value : old));
  return {
    ...state,
    armies: replace(state.armies, layout),
    offers: replace(state.offers, []),
  };
}

function move(state: ArmyState, player: number, from: number, to: number): ArmyState {
  const piece = state.board[from];
  if (
    piece === NOBODY ||
    sideOf(piece) !== player ||
    !canMove(kindOf(state, piece)) ||
    !reachFrom(state.board, from, kindOf(state, piece) === SAPPER).includes(to)
  ) {
    throw new Error('This piece cannot go there');
  }

  const target = state.board[to];
  const next: ArmyState = {
    ...state,
    board: [...state.board],
    out: [...state.out],
    last: { player, from, to, piece, met: null, fell: [] },
  };
  next.board[from] = NOBODY;

  if (target === NOBODY) {
    next.board[to] = piece;
    next.quiet++;
  } else {
    const outcome = clash(kindOf(state, piece), kindOf(state, target));
    next.last!.met = { piece: target, outcome };
    next.clashes = [...state.clashes, [piece, target, outcome]];
    next.quiet = 0;
    next.taken = state.taken.map((count, side) => {
      if (side === player && outcome !== 'defender') return count + 1;
      if (side === sideOf(target) && outcome !== 'attacker') return count + 1;
      return count;
    });
    if (outcome === 'attacker') next.board[to] = piece;
    if (outcome === 'none') next.board[to] = NOBODY;
    if (kindOf(state, target) === FLAG) fall(next, sideOf(target));
  }

  passTurn(next);
  if (!next.end && next.quiet >= QUIET_LIMIT) countTaken(next);
  return next;
}

/** The commander has fallen, so everybody knows where the flag stands */
function isFlagShown(state: ArmyState, side: number): boolean {
  const slot = state.armies[side].indexOf(COMMANDER);
  return !state.out[side] && slot >= 0 && !state.board.includes(side * ARMY_SIZE + slot);
}

export const engine: GameEngine<ArmyState, ArmyAction> = {
  start: (_playerCount, random) => ({
    offers: Array.from({ length: SIDES }, () => layoutOffers(random)),
    armies: Array.from({ length: SIDES }, () => ''),
    board: Array.from({ length: SIDES * ARMY_SIZE }, (_, piece) => piece).reduce(
      (board, piece) => {
        board[homeOf(piece)] = piece;
        return board;
      },
      Array.from({ length: NODES }, () => NOBODY)
    ),
    turn: 0,
    out: Array.from({ length: SIDES }, () => false),
    taken: Array.from({ length: SIDES }, () => 0),
    quiet: 0,
    clashes: [],
    last: null,
    end: null,
  }),

  playersToAct: state => {
    if (state.end) return [];
    if (!isPreparing(state)) return [state.turn];
    return state.armies.flatMap((army, side) => (army === '' ? [side] : []));
  },

  legalActions: (state, player) => {
    if (!engine.playersToAct(state).includes(player)) return [];
    return isPreparing(state)
      ? state.offers[player].map(layout => ({ type: 'setup', layout }))
      : movesOf(state, player);
  },

  apply: (state, player, action) => {
    if (!engine.playersToAct(state).includes(player)) throw new Error('Not this side to play');
    if ((action.type === 'setup') !== isPreparing(state)) throw new Error('Not the time for this');
    return action.type === 'setup'
      ? setUp(state, player, action.layout)
      : move(state, player, action.from, action.to);
  },

  result: state => state.end,
  isOut: (state, player) => state.out[player],

  viewFor: (state, viewer) => {
    if (state.end) return state;
    return {
      ...state,
      offers: state.offers.map((offers, side) => (side === viewer ? offers : [])),
      armies: state.armies.map((army, side) => {
        if (side === viewer) return army;
        const isShown = isFlagShown(state, side);
        return [...army]
          .map(kind => (isShown && (kind === FLAG || kind === COMMANDER) ? kind : UNKNOWN))
          .join('');
      }),
    };
  },

  revealed: (before, action) => action.type === 'move' && before.board[action.to] !== NOBODY,
};
