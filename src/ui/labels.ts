/**
 * User-facing wording (Traditional Chinese)
 */

import { EndReason, FactionColor, Match } from '../core/types';

const FACTION_NAMES: Record<FactionColor, string> = {
  green: '綠方',
  red: '紅方',
  black: '黑方',
};

export function factionName(color: FactionColor): string {
  return FACTION_NAMES[color];
}

/** What to call each player: people get numbers, the person facing the computer is 你 */
export function getPlayerNames(seats: ('human' | 'computer')[]): string[] {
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

export const END_REASONS: Record<EndReason, string> = {
  'capture-all': '吃光了對手的棋子',
  elimination: '其他兩方都出局了',
  stalemate: '對手沒有棋可以走了',
  draw: '連續 60 步沒有人吃子',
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
