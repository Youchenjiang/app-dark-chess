/**
 * Dark chess, for three and for two, for players from outside the app
 * Pure TypeScript - NO React dependencies
 */

import { createInitialMatch } from '../../core/BoardGenerator';
import { chooseComputerAction } from '../../core/ComputerPlayer';
import { executeAction, getLegalMoves, getPieceReach } from '../../core/GameEngine';
import { GAME_MODES } from '../../core/GameModes';
import { getPieceGlyph } from '../../core/glyphs';
import type { Action, EndReason, GameMode, Match, Piece } from '../../core/types';
import type { OpenPiece } from '../format';
import { COLOR_NAMES, OpenGame, drawGrid, gridMap } from '../openGame';

/** A match without its mode, which holds functions and could not be sent anywhere */
export type DarkState = Omit<Match, 'mode'>;

function toState(match: Match): DarkState {
  const state: Partial<Match> = { ...match };
  delete state.mode;
  return state as DarkState;
}

type Kind = Pick<Piece, 'factionId' | 'type' | 'glyph'>;
const nameKind = ({ factionId, type, glyph }: Kind) => `${factionId} ${type} ${glyph}`;
const kindsByMode = new Map<string, Kind[]>();

/** Every piece a game begins with */
function listKinds(mode: GameMode): Kind[] {
  const known = kindsByMode.get(mode.id);
  if (known) return known;
  const kinds = createInitialMatch(mode).board.flatMap(piece =>
    piece ? [{ factionId: piece.factionId, type: piece.type, glyph: piece.glyph }] : []
  );
  kindsByMode.set(mode.id, kinds);
  return kinds;
}

/**
 * A match as another phone sends it, which leaves out what lies face down. Everybody can work
 * out what that must be: all there is, less what has been seen. Where it lies stays unknown, so
 * the order in which it is filled in means nothing.
 */
export function fromPublic(match: Match): DarkState {
  const seen = [
    ...match.board.filter((piece): piece is Piece => piece !== null && piece.isRevealed),
    ...Object.values(match.capturedByFaction).flat(),
  ].map(nameKind);
  const hidden = listKinds(match.mode).filter(kind => {
    const at = seen.indexOf(nameKind(kind));
    if (at >= 0) seen.splice(at, 1);
    return at < 0;
  });
  return toState({
    ...match,
    board: match.board.map(piece =>
      piece && !piece.isRevealed ? { ...piece, ...hidden.shift()! } : piece
    ),
  });
}

const REASONS: Record<EndReason, string> = {
  'capture-all': '吃光對手',
  elimination: '另外兩方都出局',
  stalemate: '對手沒棋可走',
  'most-captures': '太久沒吃子，吃最多的贏',
  draw: '太久沒吃子',
};

const HIDDEN: OpenPiece = { owner: null, color: null, kind: '?' };

const THREE_RULES = [
  '三方各有顏色，棋一開始全部蓋著。還沒有顏色的人翻到沒人拿的顏色，那個顏色就是他的；翻到別人的，下輪再翻。',
  '已經有顏色的人翻到沒人拿的顏色，那個顏色還是沒人拿。只剩一人沒顏色時，剩下的顏色就是他的。',
  '輪到你時做一件事：翻一顆蓋著的棋、走一步、或吃一顆翻開的敵棋。蓋著的棋不能走也不能被吃。',
  '走得到就能吃，不分大小。',
  '帥將俥車（King、Rook）直線走，不限距離，不能越過棋子。',
  '炮包（Cannon）直線走，不限距離；吃子時中間要剛好隔一顆棋（蓋著的也算）。',
  '傌馬（Horse）走日字，相象（Minister）斜走兩格，都不會被擋。',
  '仕士（Guard）斜走一格。兵卒（Pawn）前後左右走一格。',
  '綠 12 顆：帥、將、兵 5、卒 5。紅 10 顆：仕相俥傌炮各 2。黑 10 顆：士象車馬包各 2。',
  '棋被吃光、或輪到時沒有任何事能做，就出局；留在場上的棋還是可以被吃。最後留下的贏。',
  '連續 60 步沒人吃子就結束（翻棋和走棋都算一步）：還在場上的人裡，吃最多的贏，一樣多和棋。countdown 是還剩幾步。',
];
/** Phones with the app of before this rule play without it */
export const QUIET_RULE = '連續 60 步沒人吃子就和棋（翻棋和走棋都算一步）。countdown 是還剩幾步。';
const TWO_RULES = [
  '紅黑兩方，棋一開始全部蓋著。第一個翻到的顏色就是翻的人的。',
  '輪到你時做一件事：翻一顆蓋著的棋、走一步、或吃一顆翻開的敵棋。蓋著的棋不能走也不能被吃。',
  '每顆棋都是前後左右走一格。',
  '大吃小，一樣大也能吃：帥將 King > 仕士 Guard > 相象 Minister > 俥車 Rook > 傌馬 Horse > 炮包 Cannon > 兵卒 Pawn。',
  '例外：兵卒能吃帥將，帥將不能吃兵卒。',
  '炮包吃子不看大小，但要在同一直線上，中間剛好隔一顆棋（蓋著的也算）。',
  '每方 16 顆：帥 1、仕相俥傌炮各 2、兵 5。',
  '吃光對手，或對手沒棋可走就贏。',
  QUIET_RULE,
];

export function createDarkChess(mode: GameMode, mostSteps: number): OpenGame<DarkState, Action> {
  const { cols, rows } = mode.gridDimensions;
  const isThree = mode.playerCount === 3;
  const toMatch = (state: DarkState): Match => ({ ...state, mode });
  const map = gridMap(rows, cols, false);
  const nameOf = (cell: number) => map.cells[cell].name;

  const ownerOf = (state: DarkState, factionId: string): number | null => {
    const holder = Object.entries(state.playerFactionMap).find(([, id]) => id === factionId);
    return holder ? Number(holder[0]) : null;
  };
  const colorOf = (state: DarkState, factionId: string) =>
    state.factions.find(f => f.id === factionId)!.color;
  const show = (state: DarkState, piece: Piece): OpenPiece =>
    piece.isRevealed
      ? {
          owner: ownerOf(state, piece.factionId),
          color: colorOf(state, piece.factionId),
          kind: piece.type,
        }
      : HIDDEN;
  const write = (state: DarkState, piece: Piece) =>
    COLOR_NAMES[colorOf(state, piece.factionId)] + getPieceGlyph(piece);

  const describe = (view: DarkState, action: Action) => {
    if (action.type === 'flip') {
      return { text: `翻 ${nameOf(action.pieceIndex)}`, flip: action.pieceIndex };
    }
    const { fromIndex: from, toIndex: to } = action;
    const text = `${write(view, view.board[from]!)} ${nameOf(from)} 到 ${nameOf(to)}`;
    const target = view.board[to];
    if (!target) return { text, from, to };
    return { text: `${text}，吃${write(view, target)}`, from, to, takes: show(view, target) };
  };

  return {
    id: mode.id,
    name: mode.name,
    stateVersion: 1,
    playerCounts: [mode.playerCount],
    canLookAhead: true,
    mostSteps,

    start(_players, random) {
      const match = toState(createInitialMatch(mode));
      const places = match.board.flatMap((piece, i) => (piece ? [i] : []));
      // Dealt again with the numbers given, so that a game can be repeated. The usual ids spell
      // out side and type; these say only where a piece began.
      const pieces = places.map(i => match.board[i]!);
      pieces.sort((a, b) => (a.id < b.id ? -1 : 1));
      const board = [...match.board];
      places.forEach((place, i) => {
        const pick = i + Math.floor(random() * (pieces.length - i));
        [pieces[i], pieces[pick]] = [pieces[pick], pieces[i]];
        board[place] = { ...pieces[i], id: `piece-${place}` };
      });
      return { ...match, board };
    },

    playersToAct: state => (state.status === 'ended' ? [] : [state.currentPlayerIndex]),

    legalActions(state, player) {
      if (state.status === 'ended' || player !== state.currentPlayerIndex) return [];
      const { captures, moves, flips } = getLegalMoves(toMatch(state));
      return [
        ...captures.map(move => ({ type: 'capture' as const, ...move })),
        ...moves.map(move => ({ type: 'move' as const, ...move })),
        ...flips.map(pieceIndex => ({ type: 'flip' as const, pieceIndex })),
      ];
    },

    apply(state, player, action) {
      if (player !== state.currentPlayerIndex) throw new Error('Not the turn of this player');
      return toState(executeAction(toMatch(state), action));
    },

    result: state =>
      state.status === 'ended'
        ? {
            winner: state.winner === null ? null : ownerOf(state, state.winner),
            reason: REASONS[state.endReason!],
          }
        : null,

    /**
     * Everybody knows which pieces are still hidden, only not where. So the hidden ones are laid
     * out again in a fixed order: the same for every deal that looks alike from outside, and
     * still a position that the rules and the computers can work with.
     */
    viewFor(state) {
      const hidden = state.board.filter((p): p is Piece => p !== null && !p.isRevealed);
      const kinds = hidden
        .map(({ type, factionId, glyph }) => ({ type, factionId, glyph }))
        .sort((a, b) => {
          const [first, second] = [a, b].map(k => `${k.factionId} ${k.type} ${k.glyph}`);
          return first < second ? -1 : first > second ? 1 : 0;
        });
      return {
        ...state,
        board: state.board.map(piece =>
          piece && !piece.isRevealed ? { ...piece, ...kinds.shift()! } : piece
        ),
      };
    },

    chooseAction: (view, _player, level, { random, isPastDeadline, recent }) =>
      chooseComputerAction(toMatch(view), level, {
        random,
        isPastDeadline,
        recentBoards: (recent as DarkState[]).map(({ board }) => board),
      }),

    map: () => map,

    read(view) {
      const unseen: (OpenPiece & { count: number })[] = [];
      for (const piece of view.board) {
        if (!piece || piece.isRevealed) continue;
        const { owner, color, kind } = show(view, { ...piece, isRevealed: true });
        const known = unseen.find(u => u.color === color && u.kind === kind);
        if (known) known.count++;
        else unseen.push({ owner, color, kind, count: 1 });
      }
      return {
        cells: view.board.map(piece => piece && show(view, piece)),
        countdown: view.movesWithoutCapture,
        unseen,
        sides: Object.keys(view.playerFactionMap).map(player => {
          const id = view.playerFactionMap[Number(player)];
          if (id === null) return { color: null, isOut: false, score: 0, pieces: 0 };
          return {
            color: colorOf(view, id),
            isOut: !view.activeFactions.includes(id),
            score: view.capturedByFaction[id].length,
            pieces: view.board.filter(piece => piece?.factionId === id).length,
          };
        }),
      };
    },

    describeMove: (view, _player, action) => describe(view, action),

    describeEvent(before, after, _player, action) {
      const { eliminatedFactionIds, piece } = after.lastAction!;
      const out = eliminatedFactionIds.map(id => ownerOf(after, id)!);
      const event = { ...describe(before, action), ...(out.length > 0 && { out }) };
      if (action.type !== 'flip') return event;
      return {
        ...event,
        text: `${event.text}，是${write(after, piece)}`,
        shown: show(after, piece),
      };
    },

    threats(view) {
      const match = toMatch(view);
      return view.board.flatMap((_, from) =>
        getPieceReach(match, from).captures.map(to => ({ from, to }))
      );
    },

    draw: view =>
      drawGrid(
        view.board.map(p => (p === null ? '．．' : p.isRevealed ? write(view, p) : '？？')),
        cols,
        2
      ),

    fields: [
      `棋盤 ${rows} 列 ${cols} 欄，格子從左上角一排一排編號：編號 = 列 * ${cols} + 欄。`,
      'map.cells[i] 有 x（欄）、y（列）、near（上下左右的格子）。',
      'kind 是 King、Guard、Minister、Rook、Horse、Cannon、Pawn；蓋著的棋 kind 是 ?，owner 和 color 是 null。',
      '翻開了但那個顏色還沒人拿時，owner 是 null，color 有值。',
      '走法有兩種：flip（翻哪一格），或 from 和 to；吃子時 takes 是被吃的棋。',
      'unseen 列出還蓋著的是哪些棋、各幾顆，但沒人知道在哪一格。',
      'sides[i].score 是吃了幾顆，pieces 是還剩幾顆（含蓋著的）。還沒翻到顏色時 color 是 null。',
    ],

    rules: () => (isThree ? THREE_RULES : TWO_RULES),
  };
}

export const threeKingdoms = createDarkChess(GAME_MODES.threeKingdoms, 2000);
export const classic = createDarkChess(GAME_MODES.classic, 2000);
