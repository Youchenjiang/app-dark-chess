/**
 * User-facing wording (Traditional Chinese)
 */

import { getCaptureLeader, getPieceReach } from '../core/GameEngine';
import { getPieceGlyph } from '../core/glyphs';
import { countPiecesLeft } from '../core/PublicView';
import type { Cheat } from '../store/gameStore';
import type { Problem } from '../store/onlineStore';
import type { PastGame } from '../store/pastGames';
import { LEVELS, Player, computersIn, isComputer, ownPlayer } from '../store/seats';
import type { ComputerLevel } from '../core/ComputerPlayer';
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

/**
 * What to call each player. A person alone with this phone is 你; people who share it get
 * numbers, because 你 would mean whoever holds it.
 */
export function getPlayerNames(seats: Player[]): string[] {
  const numbers = ['一', '二', '三'];
  const own = ownPlayer(seats);
  const kindOf = (seat: Player) =>
    isComputer(seat) ? '電腦' : seat === 'guest' ? '對手' : own === null ? '玩家' : '你';
  // Counted in the order of play, starting from the person
  const order = seats.map((_, i) => ((own ?? 0) + i) % seats.length);
  return seats.map((seat, player) => {
    const kind = kindOf(seat);
    const same = order.filter(other => kindOf(seats[other]) === kind);
    return same.length === 1 ? kind : `${kind}${numbers[same.indexOf(player)]}`;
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
  return countPiecesLeft(match, factionId);
}

/** What surprises people in classic mode; where a piece can go is marked on the board */
const CLASSIC_NOTES: Partial<Record<PieceType, string>> = {
  King: '不能吃兵卒',
  Pawn: '能吃帥將',
};

/** The piece that was tapped: what the marks on another side's piece mean, or a surprising rule */
export function describeSelection(match: Match, piece: Piece): string | null {
  const own = getPlayerFaction(match, match.currentPlayerIndex);
  const side = match.factions.find(f => f.id === piece.factionId)!;
  const glyph = getPieceGlyph(piece);
  const isClassic = match.mode.id === 'classic';
  if (own?.id !== side.id) {
    const { moves, captures } = getPieceReach(match, match.board.indexOf(piece));
    const marks =
      captures.length > 0 ? '，能吃圈起來的' : moves.length > 0 ? '能走到這些點' : '現在不能走';
    return `${own ? '對手' : factionName(side.color)}的${glyph}${marks}`;
  }
  const note = piece.type === 'Cannon' ? '隔一顆才能吃' : isClassic && CLASSIC_NOTES[piece.type];
  return note ? `${glyph}：${note}` : null;
}

/** What just happened, for example 「電腦一俥吃包」 */
export function describeLastAction(match: Match, playerNames: string[]): string {
  const action = match.lastAction;
  if (!action) return '開局';
  const glyph = getPieceGlyph(action.piece);
  const what = action.captured
    ? `${glyph}吃${getPieceGlyph(action.captured)}`
    : action.type === 'flip'
      ? `翻${glyph}`
      : `走${glyph}`;
  return `${playerNames[action.playerIndex]}${what}`;
}

/** From here on the count stands out, and so does whoever would win on captures */
const COUNT_NEAR = 15;

export const isCountNear = (match: Match): boolean =>
  match.movesWithoutCapture !== null && match.movesWithoutCapture <= COUNT_NEAR;

/** Actions left when players are told who would win on captures */
const COUNT_WARNING = 10;

/** Places in the order of play */
export const ORDER_NAMES = ['第一', '第二', '第三'];

export const LEVEL_NAMES: Record<ComputerLevel, string> = {
  easy: '簡單',
  normal: '普通',
  hard: '困難',
};

interface GameCounts {
  wins: number;
  losses: number;
  draws: number;
}

export const describeRecord = ({ wins, losses, draws }: GameCounts): string =>
  wins + losses + draws === 0 ? '還沒下過' : `${wins} 勝 ${losses} 敗 ${draws} 和`;

/** How a past game went: 贏, 輸 or 和 for one person, and who won when several played */
type Outcome = Pick<PastGame, 'ownColor' | 'outcome' | 'winnerColor'>;
export function describeOutcome({ ownColor, outcome, winnerColor }: Outcome): string {
  if (outcome === 'draw') return '和';
  if (ownColor) return outcome === 'win' ? '贏' : '輸';
  return winnerColor ? `${factionName(winnerColor)}贏` : '贏';
}

function describePlayers(seats: Player[]): string[] {
  const computers = computersIn(seats);
  return [
    ...(seats.includes('guest') ? ['聯機'] : seats.includes('friend') ? ['朋友'] : []),
    ...LEVELS.filter(level => computers.includes(level)).map(level => LEVEL_NAMES[level]),
  ];
}

/** The same for a game that plugs in, for example 「跳棋・普通」 */
export const describePastPlay = (gameName: string, seats: Player[]): string =>
  [gameName, ...describePlayers(seats)].join('・');

/** What a past game was played with, for example 「暗棋・困難・聯手」 or 「暗棋・朋友・普通」 */
export function describePastSetup({ modeId, seats, teamsUp, cheat }: PastGame): string {
  return [
    modeId === 'classic' ? '經典暗棋' : '暗棋',
    ...describePlayers(seats),
    teamsUp && '聯手',
    cheat && '作弊',
  ]
    .filter(Boolean)
    .join('・');
}

/** 「今天 15:47」, 「昨天 15:47」 or 「12/20」 */
export function describeWhen(time: number, now: number): string {
  const date = new Date(time);
  const today = new Date(now);
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const clock = `${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
  if (date.toDateString() === today.toDateString()) return `今天 ${clock}`;
  if (date.toDateString() === yesterday.toDateString()) return `昨天 ${clock}`;
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

/** Said only while flipping is all there is to do */
export function describeOnlyChoice(match: Match): string | null {
  const faction = getPlayerFaction(match, match.currentPlayerIndex);
  return faction && match.board.some(p => p?.isRevealed && p.factionId === faction.id)
    ? null
    : '翻一顆';
}

/** What was picked in cheat mode, for example 「你是綠方，第二個走」 */
export function describeCheat(
  { color, order, peeks, computerPeeks }: Cheat,
  seats: Player[]
): string {
  const [name] = getPlayerNames(seats);
  const isAlone = name === '你';
  const people = isAlone ? '你' : '玩家';
  const who = peeks && computerPeeks ? `${people}和電腦都` : peeks ? people : '電腦';
  return [
    color && `${name}是${factionName(color)}`,
    `${isAlone || color ? '' : name}${ORDER_NAMES[order]}個走`,
    (peeks || computerPeeks) && `${who}偷看暗棋`,
  ]
    .filter(Boolean)
    .join('，');
}

/** Something the last action changed that players could miss, or null */
export function describeEvent(
  match: Match,
  before: Match | undefined,
  seats: Player[]
): string | null {
  const action = match.lastAction;
  if (!action || match.status === 'ended') return null;
  const names = getPlayerNames(seats);
  const nameSide = (factionId: string) =>
    factionName(match.factions.find(f => f.id === factionId)!.color);

  if (action.eliminatedFactionIds.length > 0) {
    return action.eliminatedFactionIds
      .map(id => `${names[findPlayerByFaction(match, id)]}出局`)
      .join('，');
  }

  if (action.type === 'flip' && match.playerFactionMap[action.playerIndex] === null) {
    return `${nameSide(action.piece.factionId)}有人了，${names[action.playerIndex]}下輪再翻`;
  }

  if (match.movesWithoutCapture === COUNT_WARNING) {
    if (!match.mode.ruleSet.mostCapturesWin) return `再 ${COUNT_WARNING} 步沒吃子就和棋`;
    const leader = getCaptureLeader(match);
    const standing = leader ? `${names[findPlayerByFaction(match, leader)]}領先` : '平手';
    return `再 ${COUNT_WARNING} 步結算，${standing}`;
  }

  const newSides = Object.entries(match.playerFactionMap)
    .filter(([player, id]) => id && !isComputer(seats[Number(player)]))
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
  if (action.type === 'flip') return '翻藍圈那顆';
  const glyph = getPieceGlyph(match.board[action.fromIndex]!);
  const target = match.board[action.toIndex];
  return target ? `${glyph}吃${getPieceGlyph(target)}` : `${glyph}走到藍圈`;
}

const END_REASONS: Record<EndReason, string> = {
  'capture-all': '吃光對手',
  elimination: '另外兩方出局',
  stalemate: '對手沒棋可走',
  'most-captures': '60 步沒人吃子，吃最多的贏',
  draw: '60 步沒人吃子，吃得一樣多',
};
const DRAW_WITHOUT_COUNT = '60 步沒人吃子，算和棋';

/** Why a game ended */
export const describeEndReason = ({ endReason, mode }: Match): string =>
  (endReason ?? 'draw') === 'draw' && !mode.ruleSet.mostCapturesWin
    ? DRAW_WITHOUT_COUNT
    : END_REASONS[endReason ?? 'draw'];

/** What the count above the board leads to */
export const describeCount = ({ mode }: Match): string =>
  mode.ruleSet.mostCapturesWin ? END_REASONS['most-captures'] : DRAW_WITHOUT_COUNT;

/** Why a room could not be opened or reached */
export const ONLINE_PROBLEMS: Record<Problem, string> = {
  'no-wifi': '先連上 Wi-Fi',
  'no-port': '開不了房，再試一次',
  'not-found': '找不到房間',
  version: '版本不同，每支都要更新',
  full: '房間滿了',
  closed: '房間關了',
};

const ERROR_MESSAGES: Record<string, string> = {
  'Must flip a piece first': '先翻一顆棋',
  "Not current faction's turn": '不是你的棋',
  'Destination not adjacent': '只能走一格',
  'Illegal move for this piece type': '走不到那裡',
  'Illegal capture for this piece type': '吃不到那裡',
  'Target not adjacent': '只能吃旁邊的',
  'Target not revealed': '蓋著的不能吃',
  'Cannon target not in straight line': '炮只能直線吃',
  'Cannon cannot capture adjacent piece': '炮要隔一顆才能吃',
  'Cannon requires exactly one screen to capture': '炮要剛好隔一顆',
  'King cannot capture Pawn': '帥將不能吃兵卒',
  'Invalid capture: rank too low': '對方比較大',
};

export function errorMessage(error: string): string {
  return ERROR_MESSAGES[error] ?? '不能這樣走';
}
