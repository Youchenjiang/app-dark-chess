/**
 * User-facing wording (Traditional Chinese)
 */

import { getCaptureLeader } from '../core/GameEngine';
import { getPieceGlyph } from '../core/glyphs';
import type { Cheat } from '../store/gameStore';
import { Action, EndReason, FactionColor, Match, Piece, PieceType } from '../core/types';

/**
 * Longest text for the hint line, counted in full-width characters. That is what a 320 dp wide
 * phone shows on one line at the largest text size used there, with some room for wide fonts.
 */
export const MAX_HINT_LENGTH = 15;

const FACTION_NAMES: Record<FactionColor, string> = {
  green: '綠方',
  red: '紅方',
  black: '黑方',
};

export function factionName(color: FactionColor): string {
  return FACTION_NAMES[color];
}

/** What to call each player: people get numbers, the person facing the computer is 你 */
type Seat = 'human' | 'computer';

export function getPlayerNames(seats: Seat[]): string[] {
  const numbers = ['一', '二', '三'];
  const isAgainstComputer = seats.includes('computer');
  const isOnlyComputer = seats.filter(seat => seat === 'computer').length === 1;
  return seats.map((seat, player) => {
    if (seat === 'computer') return isOnlyComputer ? '電腦' : `電腦${numbers[player - 1]}`;
    return isAgainstComputer ? '你' : `玩家${numbers[player]}`;
  });
}

export function getPlayerFaction(match: Match, playerIndex: number) {
  const factionId = match.playerFactionMap[playerIndex];
  return match.factions.find(f => f.id === factionId);
}

/** Player who holds a faction, or -1 while nobody does */
export function findPlayerByFaction(match: Match, factionId: string): number {
  const entry = Object.entries(match.playerFactionMap).find(([, id]) => id === factionId);
  return entry ? Number(entry[0]) : -1;
}

/** Pieces a faction still has on the board, face-down ones included */
export function countPieces(match: Match, factionId: string): number {
  return match.board.filter(p => p !== null && p.factionId === factionId).length;
}

const THREE_KINGDOMS_MOVES: Record<PieceType, string> = {
  King: '直線走多遠都行',
  Rook: '直線走多遠都行',
  Cannon: '直線走，隔一顆才能吃',
  Horse: '走日字，不怕被擋',
  Minister: '斜走兩步，不怕被擋',
  Guard: '斜走一步',
  Pawn: '前後左右走一步',
};

const CLASSIC_MOVES: Record<PieceType, string> = {
  King: '走一格，不能吃兵卒',
  Guard: '走一格，不能吃帥將',
  Minister: '走一格，吃相象以下',
  Rook: '走一格，吃俥車以下',
  Horse: '走一格，吃傌馬以下',
  Cannon: '走一格，隔一顆才能吃',
  Pawn: '走一格，能吃帥將兵卒',
};

/** One line on how a piece moves and captures. If it is not one's own, that comes first. */
export function describeSelection(match: Match, piece: Piece): string {
  const moves = match.mode.id === 'classic' ? CLASSIC_MOVES : THREE_KINGDOMS_MOVES;
  const own = getPlayerFaction(match, match.currentPlayerIndex);
  const side = match.factions.find(f => f.id === piece.factionId)!;
  const owner = !own ? `${factionName(side.color)}的` : own.id === side.id ? '' : '對手的';
  return `${owner}${getPieceGlyph(piece)}：${moves[piece.type]}`;
}

/** What just happened, for example 「電腦一：俥吃包」 */
export function describeLastAction(match: Match, playerNames: string[]): string {
  const action = match.lastAction;
  if (!action) return '開局';
  const glyph = getPieceGlyph(action.piece);
  const what = action.captured
    ? `${glyph}吃${getPieceGlyph(action.captured)}`
    : action.type === 'flip'
      ? `翻出${glyph}`
      : `走${glyph}`;
  return `${playerNames[action.playerIndex]}：${what}`;
}

/** Actions left when players are told who would win on captures */
const COUNT_WARNING = 10;

/** Places in the order of play */
export const ORDER_NAMES = ['第一', '第二', '第三'];

/** What was picked in cheat mode, for example 「你是綠方，第二個走」 */
export function describeCheat({ color, order, peeks, computerPeeks }: Cheat): string {
  const who = peeks && computerPeeks ? '你和電腦都' : peeks ? '你' : '電腦';
  return [
    color && `你是${factionName(color)}`,
    `${ORDER_NAMES[order]}個走`,
    (peeks || computerPeeks) && `${who}偷看暗棋`,
  ]
    .filter(Boolean)
    .join('，');
}

/** Shown while a computer is choosing, with whatever makes it harder to beat */
export function describeThinking(isTeam: boolean, cheat: Cheat | null): string {
  if (cheat?.computerPeeks)
    return isTeam ? '電腦聯手對付你，還偷看暗棋…' : '電腦正偷看暗棋，想下一步…';
  return isTeam ? '兩個電腦正聯手對付你…' : '電腦在想下一步…';
}

/** Something the last action changed that players could miss, or null */
export function describeEvent(
  match: Match,
  before: Match | undefined,
  seats: Seat[]
): string | null {
  const action = match.lastAction;
  if (!action || match.status === 'ended') return null;
  const names = getPlayerNames(seats);
  const nameSide = (factionId: string) =>
    factionName(match.factions.find(f => f.id === factionId)!.color);

  if (action.eliminatedFactionIds.length > 0) {
    return action.eliminatedFactionIds
      .map(id => `${names[findPlayerByFaction(match, id)]}（${nameSide(id)}）出局了`)
      .join('，');
  }

  if (action.type === 'flip' && match.playerFactionMap[action.playerIndex] === null) {
    return `${nameSide(action.piece.factionId)}已經有人了，${names[action.playerIndex]}下一輪再翻一次`;
  }

  if (match.movesWithoutCapture === COUNT_WARNING) {
    const leader = getCaptureLeader(match);
    const standing = leader ? `目前${names[findPlayerByFaction(match, leader)]}吃最多` : '目前平手';
    return `再 ${COUNT_WARNING} 步沒人吃子就結算，${standing}`;
  }

  const newSides = Object.entries(match.playerFactionMap)
    .filter(([player, id]) => id && seats[Number(player)] === 'human')
    .filter(([player]) => before && before.playerFactionMap[Number(player)] === null)
    .map(([player, id]) => `${names[Number(player)]}是${nameSide(id!)}`);
  return newSides.length > 0 ? newSides.join('，') : null;
}

/** What the others did since this player last played, oldest first, or null */
export function describeOthersActions(
  match: Match,
  history: Match[],
  playerNames: string[]
): string | null {
  const actions: string[] = [];
  const recent = [...history, match].slice(-(match.mode.playerCount - 1)).reverse();
  for (const state of recent) {
    if (!state.lastAction || state.lastAction.playerIndex === match.currentPlayerIndex) break;
    actions.unshift(describeLastAction(state, playerNames));
  }
  return actions.length > 0 ? actions.join('　') : null;
}

export function describeSuggestion(match: Match, action: Action): string {
  if (action.type === 'flip') return '建議：翻開藍圈的那顆棋';
  const glyph = getPieceGlyph(match.board[action.fromIndex]!);
  const target = match.board[action.toIndex];
  return target ? `建議：用${glyph}吃掉${getPieceGlyph(target)}` : `建議：把${glyph}走到藍圈`;
}

export const END_REASONS: Record<EndReason, string> = {
  'capture-all': '吃光了對手的棋子',
  elimination: '其他兩方都出局了',
  stalemate: '對手沒有棋可以走了',
  'most-captures': '滿 60 步沒人吃子，吃最多的贏',
  draw: '滿 60 步沒人吃子，吃得一樣多',
};

const ERROR_MESSAGES: Record<string, string> = {
  'Must flip a piece first': '先翻一顆棋子，決定你是哪一方',
  "Not current faction's turn": '這不是你的棋子',
  'Destination not adjacent': '只能走到旁邊的一格',
  'Illegal move for this piece type': '這顆棋子走不到那裡',
  'Illegal capture for this piece type': '這顆棋子吃不到那裡',
  'Target not adjacent': '只能吃旁邊的棋子',
  'Target not revealed': '還沒翻開的棋子不能吃',
  'Cannon target not in straight line': '炮只能直線吃子',
  'Cannon cannot capture adjacent piece': '炮要隔一顆棋子才能吃',
  'Cannon requires exactly one screen to capture': '炮中間要剛好隔一顆棋子',
  'King cannot capture Pawn': '將和帥不能吃兵和卒',
  'Invalid capture: rank too low': '對方比較大，吃不了',
};

export function errorMessage(error: string): string {
  return ERROR_MESSAGES[error] ?? '這一步不能走';
}
