/**
 * Game engine: validation and execution of game actions (Multi-mode support)
 * Pure TypeScript - NO React dependencies
 */

import {
  Action,
  Match,
  ValidationResult,
  WinResult,
  LegalMoveSet,
  LastAction,
  EndReason,
} from './types';

/** Actions in a row without a capture before a Three Kingdoms match goes to most captures */
export const DRAW_COUNTER_START = 60;

/**
 * Validate if a flip action is legal
 */
export function validateFlip(match: Match, pieceIndex: number): ValidationResult {
  if (match.status === 'ended') {
    return { isValid: false, error: 'Match already ended' };
  }

  if (pieceIndex < 0 || pieceIndex >= match.board.length) {
    return { isValid: false, error: 'Invalid piece index' };
  }

  const piece = match.board[pieceIndex];
  if (piece === null) {
    return { isValid: false, error: 'No piece at index' };
  }

  if (piece.isRevealed) {
    return { isValid: false, error: 'Piece already revealed' };
  }

  return { isValid: true };
}

/**
 * Assign factions after a flip while at least one player has no faction yet.
 *
 * - Classic: the flipper gets the flipped faction, the opponent gets the other one.
 * - Three Kingdoms: the flipper gets the flipped faction unless someone already holds it.
 *   Once two factions are taken, the last player receives the remaining one.
 */
function assignFactions(match: Match, flippedFactionId: string): Record<number, string | null> {
  const map = { ...match.playerFactionMap };
  const isTaken = (id: string) => Object.values(map).includes(id);

  if (map[match.currentPlayerIndex] === null && !isTaken(flippedFactionId)) {
    map[match.currentPlayerIndex] = flippedFactionId;
  }

  const unassigned = Object.keys(map)
    .map(Number)
    .filter(player => map[player] === null);
  const remaining = match.factions.map(f => f.id).filter(id => !isTaken(id));

  if (unassigned.length === 1 && remaining.length === 1) {
    map[unassigned[0]] = remaining[0];
  }

  return map;
}

/** Is this player still taking turns? (unassigned players are, until every faction is taken) */
function isPlayerInRotation(match: Match, playerIndex: number): boolean {
  const factionId = match.playerFactionMap[playerIndex];
  return factionId === null || match.activeFactions.includes(factionId);
}

/** Give the turn to a player and keep currentFactionIndex pointing at that player's faction */
function setTurn(match: Match, playerIndex: number): Match {
  const factionId = match.playerFactionMap[playerIndex];
  return {
    ...match,
    currentPlayerIndex: playerIndex,
    currentFactionIndex: factionId === null ? 0 : match.activeFactions.indexOf(factionId),
  };
}

/** Next player after `playerIndex` who still takes turns */
function nextPlayerIndex(match: Match, playerIndex: number): number {
  const count = match.mode.playerCount;
  let next = (playerIndex + 1) % count;
  while (next !== playerIndex && !isPlayerInRotation(match, next)) {
    next = (next + 1) % count;
  }
  return next;
}

/**
 * The faction still playing that has captured the most, or null when several share first
 * place, or when captures do not decide this mode. Factions that are out cannot win, however
 * much they captured.
 */
export function getCaptureLeader(match: Match): string | null {
  if (!match.mode.ruleSet.mostCapturesWin) return null;
  const counts = match.activeFactions.map(id => match.capturedByFaction[id].length);
  const most = Math.max(...counts);
  const leaders = match.activeFactions.filter((_, i) => counts[i] === most);
  return leaders.length === 1 ? leaders[0] : null;
}

function hasAnyAction(match: Match): boolean {
  const legal = getLegalMoves(match);
  return legal.flips.length + legal.moves.length + legal.captures.length > 0;
}

function endMatch(match: Match, winner: string | null, endReason: EndReason): Match {
  return { ...match, status: 'ended', winner, endReason };
}

/**
 * Finish an action: record it, detect the end of the match, and pass the turn.
 *
 * This is the only place that rotates turns, so flips, moves and captures all skip
 * eliminated players the same way.
 */
function finishAction(match: Match, action: LastAction): Match {
  let next: Match = {
    ...match,
    lastAction: action,
    turnCount: (match.turnCount ?? 0) + 1,
  };

  if (next.activeFactions.length === 1) {
    const reason = next.mode.playerCount > 2 ? 'elimination' : 'capture-all';
    return endMatch(next, next.activeFactions[0], reason);
  }

  if (next.mode.ruleSet.checkDrawCondition(next)) {
    const leader = getCaptureLeader(next);
    return endMatch(next, leader, leader ? 'most-captures' : 'draw');
  }

  const result = checkWinCondition(next, { skipStalemate: true });
  if (result.hasEnded) {
    return endMatch(next, result.winner!, result.reason!);
  }

  next = setTurn(next, nextPlayerIndex(next, action.playerIndex));

  // A player with no legal action at all is out (classic: the opponent wins at once)
  while (next.status === 'in-progress' && !hasAnyAction(next)) {
    const stuckFactionId = next.activeFactions[next.currentFactionIndex];
    const activeFactions = next.activeFactions.filter(id => id !== stuckFactionId);
    next = {
      ...next,
      activeFactions,
      lastAction: {
        ...action,
        eliminatedFactionIds: [...next.lastAction!.eliminatedFactionIds, stuckFactionId],
      },
    };
    if (activeFactions.length === 1) {
      return endMatch(next, activeFactions[0], 'stalemate');
    }
    next = setTurn(next, nextPlayerIndex(next, next.currentPlayerIndex));
  }

  return next;
}

/** Draw counter after an action without a capture */
function tickDrawCounter(match: Match): number | null {
  return match.movesWithoutCapture === null ? null : Math.max(0, match.movesWithoutCapture - 1);
}

/**
 * Execute a flip action and return new match state
 * Handles faction assignment while players are still picking sides (First Flip Rule)
 */
export function executeFlip(match: Match, pieceIndex: number): Match {
  const validation = validateFlip(match, pieceIndex);
  if (!validation.isValid) {
    throw new Error(validation.error);
  }

  const piece = { ...match.board[pieceIndex]!, isRevealed: true };
  const board = [...match.board];
  board[pieceIndex] = piece;

  let next: Match = { ...match, board };

  if (match.status === 'waiting-first-flip') {
    // Flips that pick sides do not use up the draw counter
    const playerFactionMap = assignFactions(match, piece.factionId);
    const allAssigned = Object.values(playerFactionMap).every(id => id !== null);
    next = {
      ...next,
      playerFactionMap,
      status: allAssigned ? 'in-progress' : 'waiting-first-flip',
    };
  } else {
    next = { ...next, movesWithoutCapture: tickDrawCounter(match) };
  }

  return finishAction(next, {
    type: 'flip',
    playerIndex: match.currentPlayerIndex,
    fromIndex: pieceIndex,
    toIndex: pieceIndex,
    piece,
    eliminatedFactionIds: [],
  });
}

/**
 * Validate if a move action is legal (delegate to RuleSet)
 */
export function validateMove(match: Match, fromIndex: number, toIndex: number): ValidationResult {
  return match.mode.ruleSet.validateMove(match, fromIndex, toIndex);
}

/**
 * Execute a move action and return new match state
 */
export function executeMove(match: Match, fromIndex: number, toIndex: number): Match {
  const validation = validateMove(match, fromIndex, toIndex);
  if (!validation.isValid) {
    throw new Error(validation.error);
  }

  const piece = match.board[fromIndex]!;
  const board = [...match.board];
  board[toIndex] = piece;
  board[fromIndex] = null;

  return finishAction(
    { ...match, board, movesWithoutCapture: tickDrawCounter(match) },
    {
      type: 'move',
      playerIndex: match.currentPlayerIndex,
      fromIndex,
      toIndex,
      piece,
      eliminatedFactionIds: [],
    }
  );
}

/**
 * Validate if a capture action is legal (delegate to RuleSet)
 */
export function validateCapture(
  match: Match,
  fromIndex: number,
  toIndex: number
): ValidationResult {
  return match.mode.ruleSet.validateCapture(match, fromIndex, toIndex);
}

/**
 * Execute a capture action and return new match state
 */
export function executeCapture(match: Match, fromIndex: number, toIndex: number): Match {
  const validation = validateCapture(match, fromIndex, toIndex);
  if (!validation.isValid) {
    throw new Error(validation.error);
  }

  const piece = match.board[fromIndex]!;
  const captured = { ...match.board[toIndex]!, isDead: true };
  const board = [...match.board];
  board[toIndex] = piece;
  board[fromIndex] = null;

  // A faction with no pieces left (face-down ones count) is out
  // A faction that got stuck is out already, though its pieces can still be captured
  const isWipedOut =
    match.activeFactions.includes(captured.factionId) &&
    !board.some(p => p !== null && p.factionId === captured.factionId);

  return finishAction(
    {
      ...match,
      board,
      capturedByFaction: {
        ...match.capturedByFaction,
        [piece.factionId]: [...match.capturedByFaction[piece.factionId], captured],
      },
      activeFactions: isWipedOut
        ? match.activeFactions.filter(id => id !== captured.factionId)
        : match.activeFactions,
      movesWithoutCapture: match.movesWithoutCapture === null ? null : DRAW_COUNTER_START,
    },
    {
      type: 'capture',
      playerIndex: match.currentPlayerIndex,
      fromIndex,
      toIndex,
      piece,
      captured,
      eliminatedFactionIds: isWipedOut ? [captured.factionId] : [],
    }
  );
}

/** Execute any action */
export function executeAction(match: Match, action: Action): Match {
  switch (action.type) {
    case 'flip':
      return executeFlip(match, action.pieceIndex);
    case 'move':
      return executeMove(match, action.fromIndex, action.toIndex);
    case 'capture':
      return executeCapture(match, action.fromIndex, action.toIndex);
  }
}

/**
 * Check win condition (delegate to RuleSet).
 * The count of actions without a capture is settled where turns are finished.
 */
export function checkWinCondition(
  match: Match,
  options: { skipStalemate?: boolean } = {}
): WinResult {
  const result = match.mode.ruleSet.checkWinCondition(match);
  if (options.skipStalemate && result.reason === 'stalemate') {
    return { hasEnded: false };
  }
  return result;
}

/**
 * Get all legal moves for current faction (delegate to RuleSet)
 */
export function getLegalMoves(match: Match): LegalMoveSet {
  return match.mode.ruleSet.getLegalMoves(match);
}

/**
 * Where any face-up piece could go if it were its side's turn, whoever is playing now
 */
export function getPieceReach(
  match: Match,
  index: number
): { moves: number[]; captures: number[] } {
  const piece = match.board[index];
  if (!piece?.isRevealed || match.status === 'ended') return { moves: [], captures: [] };

  // Look at the board as if that side were the only one to play
  const { moves, captures } = getLegalMoves({
    ...match,
    status: 'in-progress',
    activeFactions: [piece.factionId],
    currentFactionIndex: 0,
    playerFactionMap: { [match.currentPlayerIndex]: piece.factionId },
  });
  const targetsOf = (list: { fromIndex: number; toIndex: number }[]) =>
    list.filter(m => m.fromIndex === index).map(m => m.toIndex);
  return { moves: targetsOf(moves), captures: targetsOf(captures) };
}
