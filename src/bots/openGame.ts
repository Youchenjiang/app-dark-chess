/**
 * What a game brings along so that players from outside the app can join in
 * Pure TypeScript - NO React dependencies
 */

import type { GameResult, Level, SideColor, ThinkingOptions } from '../games/types';
import type { OpenEvent, OpenMap, OpenMove, OpenSide, OpenTurn } from './format';

type Described = Omit<OpenMove, 'id'>;
type Seen = Omit<OpenEvent, 'player' | 'layout'>;

/**
 * S is a full position, A an action. Everything that ends up in front of a player works on
 * `viewFor`, never on the full position, so nothing can slip out here.
 */
export interface OpenGame<S = any, A = any> {
  id: string;
  name: string;
  playerCounts: number[];
  /** Of the positions, which phones send as they are; the `version` of the game in the app */
  stateVersion: number;

  /** Boards to choose from, the usual one first. A game goes on one of them. */
  boards?: { id: string; name: string }[];
  /** The one a position belongs to */
  boardOf?(state: S): string;
  /** The same game on another one; undefined when there is none with this id */
  onBoard?(id: string): OpenGame<S, A> | undefined;

  /** Whether trying a move out on a view tells what would happen */
  canLookAhead: boolean;
  /** A game that goes on for longer than this many moves is a draw */
  mostSteps: number;

  start(players: number, random: () => number): S;
  playersToAct(state: S): number[];
  legalActions(state: S, player: number): A[];
  apply(state: S, player: number, action: A): S;
  result(state: S): GameResult | null;
  viewFor(state: S, player: number): S;
  chooseAction(view: S, player: number, level: Level, options: ThinkingOptions): A;

  /** What happens by itself, without asking the player whose turn it is */
  automatic?(state: S): A | null;

  map(players: number): OpenMap;
  read(view: S): Pick<
    OpenTurn,
    'cells' | 'countdown' | 'unseen' | 'counts' | 'dice' | 'attacks'
  > & {
    sides: OpenSide[];
  };
  describeMove(view: S, player: number, action: A): Described;
  /** `after` is the same viewer's view of what came of it */
  describeEvent(before: S, after: S, player: number, action: A): Seen;
  /** An action that is legal without being listed, such as a setup of one's own */
  readAnswer?(answer: Partial<OpenMove>): A | null;
  /** Every capture that anybody could make if it were their turn, in games of capturing */
  threats?(view: S): { from: number; to: number }[];
  /** The board in letters */
  draw(view: S, player: number): string;
  /** The rules in words, one line each */
  rules(players: number): string[];
  /** What this game puts in `cells` and in the map, one line each */
  fields: string[];
}

export const COLOR_NAMES: Record<SideColor, string> = { red: '紅', green: '綠', black: '黑' };

const LETTERS = 'abcdefghijklmnopqrstuvwxyz';

/** A board of rows and columns: a1 is the top left cell */
export function gridMap(rows: number, cols: number, isDiagonalNear: boolean): OpenMap {
  const cells = Array.from({ length: rows * cols }, (_, i) => {
    const x = i % cols;
    const y = Math.floor(i / cols);
    const near: number[] = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const isStraight = (dx === 0) !== (dy === 0);
        const isInside = x + dx >= 0 && x + dx < cols && y + dy >= 0 && y + dy < rows;
        if (isInside && (isStraight || (isDiagonalNear && dx !== 0 && dy !== 0))) {
          near.push((y + dy) * cols + x + dx);
        }
      }
    }
    return { name: LETTERS[x] + (y + 1), x, y, near };
  });
  return { cells };
}

const wide = (text: string) =>
  [...text]
    .map(c => (c === ' ' ? '　' : String.fromCodePoint(c.codePointAt(0)! + 0xfee0)))
    .join('');

/** Rows and columns with their names; every entry of `cells` is `width` full-width characters */
export function drawGrid(cells: string[], cols: number, width: number): string {
  const head = Array.from({ length: cols }, (_, x) => wide(LETTERS[x].padEnd(width))).join(' ');
  const lines = [`   ${head}`];
  for (let i = 0; i < cells.length; i += cols) {
    lines.push(`${String(i / cols + 1).padStart(2)} ${cells.slice(i, i + cols).join(' ')}`);
  }
  return lines.join('\n');
}
