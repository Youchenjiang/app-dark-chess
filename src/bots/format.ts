/**
 * What a player from outside the app gets to see and may answer: a program somebody pasted, an AI
 * that comes in over MCP, or a program in any other language. All of them get the same thing.
 * Pure TypeScript - NO React dependencies
 *
 * Everything here is plain JSON. Adding a field is fine; changing or removing one, or changing
 * what it means, raises VERSION. What a player may not know is never in it.
 */

import type { SideColor } from '../games/types';

export const VERSION = 1;

export interface OpenPiece {
  /** The player it belongs to, or null when nobody knows yet */
  owner: number | null;
  color: SideColor | null;
  /** What it is, in the words of the game, or '?' */
  kind: string;
  /** Only where it helps to follow a hidden piece: the cell it was set up on */
  home?: number;
  /** How many stand there, in games where a cell can hold several */
  count?: number;
}

/** What may be done. Exactly one of flip, place, layout, throw, or from with to, says what it is. */
export interface OpenMove {
  /** Its place in `moves`, which will do as an answer */
  id: number;
  /** In words, for people and language models */
  text: string;
  from?: number;
  to?: number;
  flip?: number;
  place?: number;
  layout?: string;
  /** Dice have to be thrown. Only seen when looking ahead; in a game that happens by itself. */
  throw?: true;
  /** The die that is used */
  die?: number;
  /** The piece that is attacked */
  takes?: OpenPiece;
  /** Pieces of others that turn into one's own */
  turns?: number;
  /** Steps closer to the goal, in a race; below 0 is away from it */
  nearer?: number;
}

/** What somebody did, as this player saw it */
export interface OpenEvent extends Omit<OpenMove, 'id' | 'layout'> {
  player: number;
  /** The piece that was turned over */
  shown?: OpenPiece;
  /** Who was left after an attack on a hidden piece */
  left?: 'attacker' | 'defender' | 'none';
  /** Players this knocked out */
  out?: number[];
  /** What was thrown */
  dice?: number[];
}

export interface OpenSide {
  color: SideColor | null;
  isOut: boolean;
  /** What is counted when a game is decided by counting; more is better */
  score: number;
  /** Pieces on the board, face-down ones included */
  pieces: number;
}

export interface OpenTurn {
  version: typeof VERSION;
  /** The id of the game, such as three-kingdoms */
  game: string;
  players: number;
  /** The player who is to answer, from 0 */
  you: number;
  /** Moves played so far, by everybody */
  step: number;
  /** One entry per cell of the map; null is empty */
  cells: (OpenPiece | null)[];
  sides: OpenSide[];
  /** Everything that may be played now; never empty while the game goes on */
  moves: OpenMove[];
  /** What the others did since this player's last move, oldest first */
  last: OpenEvent[];
  /** Moves left until the game is ended, by counting or as a draw; null without such a rule */
  countdown: number | null;
  /** Pieces nobody has seen yet, in games where pieces lie face down */
  unseen?: (OpenPiece & { count: number })[];
  /** Pieces by player and cell, in games where a cell can hold several */
  counts?: number[][];
  /** Dice still to be used */
  dice?: number[];
  /** Every attack so far, in games with hidden armies */
  attacks?: { attacker: number; defender: number; left: 'attacker' | 'defender' | 'none' }[];
  result: { winner: number | null; reason: string } | null;
}

export interface OpenCell {
  /** What `text` calls it */
  name: string;
  /** Where it is drawn; also row and column on a square board */
  x: number;
  y: number;
  /** Cells right next to it */
  near: number[];
  /** Anything else a game has to say about a cell */
  [more: string]: unknown;
}

/** What never changes during a game */
export interface OpenMap {
  cells: OpenCell[];
  /** What each player should know about their own side of the board, by player */
  sides?: Record<string, unknown>[];
}

/** The number of a move, the move itself, or enough of it to tell which one is meant */
export type OpenAnswer = number | Partial<OpenMove>;
