/**
 * What a game brings to the app. The app keeps the menu, setup, turns, computers' pauses, undo,
 * saving, past games, records, sounds and dialogs, and only ever talks to a game through this.
 *
 * Players are numbered from 0 in the order of play. A person facing computers is always player 0.
 */

import type React from 'react';
import type { FactionColor } from '../core/types';

export type Level = 'easy' | 'normal' | 'hard';
/** The three colours of the app; two-player games may use any two */
export type SideColor = FactionColor;

/** Who won: one player, or none for a draw. `reason` is one short line, such as 吃光對手. */
export interface GameResult {
  winner: number | null;
  reason: string;
}

/**
 * The rules, as plain functions: no React, no clock, no Math.random, no stored variables.
 *
 * A state S and an action A are plain JSON (no undefined, no functions, no classes), because the
 * app writes them to storage and sends them to other phones. Aim for a state under 4 KB.
 */
export interface GameEngine<S, A> {
  /**
   * `playerCount` is one of the game's `playerCounts`; use `random` for every shuffle. `variant`
   * is the id of one of its `variants`; without one, or with one it does not know, the first.
   */
  start(playerCount: number, random: () => number, variant?: string): S;
  /**
   * Everyone who may act now: usually one player, several where all prepare at once, such as
   * setting up hidden pieces. Empty only once there is a result.
   */
  playersToAct(state: S): number[];
  /**
   * Everything this player may do. Must also work, with the same answer, on their own view.
   * Only while preparing, where the choices are countless, a few ready-made ones will do.
   */
  legalActions(state: S, player: number): A[];
  /**
   * For games with countless actions, such as a pull in any direction: whether a player may do
   * this, which can be anything another phone sent. `legalActions` then lists only some of them.
   */
  isAllowed?(state: S, player: number, action: unknown): boolean;
  /** A new state; the old one stays as it was. Throws on an action that is not legal. */
  apply(state: S, player: number, action: A): S;
  result(state: S): GameResult | null;
  /** Players still in the game. Whoever is out is skipped, and has lost. */
  isOut(state: S, player: number): boolean;
  /**
   * The state as one player may see it, hidden things replaced by something that gives nothing
   * away (ids included). A viewer of null is somebody who only watches. Without hidden things,
   * return the state itself.
   */
  viewFor(state: S, viewer: number | null): S;
  /** The action showed somebody something they did not know, so it can never be undone */
  revealed(before: S, action: A): boolean;
}

export interface ThinkingOptions {
  random: () => number;
  /** Ask often: once true, answer at once with the best action so far */
  isPastDeadline: () => boolean;
  /** Earlier views, newest last, for not repeating positions */
  recent: unknown[];
}

/** What just happened, for the status line, the sounds and the marks */
export interface ActionNote {
  /** Without the player's name, such as 俥吃包 or 翻卒. At most 5 characters. */
  text: string;
  sound: 'flip' | 'move' | 'capture';
}

/** How an action that takes longer than a step is shown */
export interface Showing {
  /** Until it is over and the next player may go on */
  ms: number;
  /** What is heard, and when, in place of the sound in the note */
  sounds: { at: number; sound: 'move' | 'capture' }[];
}

export interface BoardProps<S, A> {
  /** Already the viewer's own view */
  state: S;
  /** Who is looking and may act, or null while watching, waiting, or looking back */
  player: number | null;
  /**
   * The player this phone belongs to, also while they wait. Stays the same through a game, so a
   * board with sides can turn towards them. Null when nobody's side comes first.
   */
  viewer?: number | null;
  /** The latest actions, newest first, to mark on the board: one per other player */
  recent: { player: number; action: A }[];
  /** The action the hint button suggests, to mark on the board */
  suggestion: A | null;
  /** Space the board may use. It stays inside, and never changes size during a game. */
  width: number;
  height: number;
  onAction: (action: A) => void;
  /** One line about what is touched right now (at most 15 characters), or null */
  onHint: (text: string | null) => void;
}

export interface PlayerCard {
  /** Null while the side is not decided yet */
  color: SideColor | null;
  /** The one number that matters, in words: 剩 8, 12 子, 進 4. At most 5 characters. */
  text: string;
}

export interface PictureProps {
  width: number;
  height: number;
  /** False on cards out of view and where people want less motion: then one still moment */
  isPlaying: boolean;
}

export interface RuleCard {
  /** The one line under the picture, at most 11 characters */
  line: string;
  /**
   * Shows the rule happening, with `Stage` and `Actor`. Stays inside this space. It may hold
   * something to press, but nothing that scrolls.
   */
  Picture: React.FC<PictureProps>;
  /** Read out in place of the picture. Left out when what is in it speaks for itself. */
  spoken?: string;
}

export interface GameRules {
  /** Three to five: what a turn is, how pieces go, what takes what, how one wins */
  cards: RuleCard[];
  /** Every rule that no card tells, one short sentence each */
  details: string[];
}

/** One of the boards a game can be played on */
export interface GameVariant {
  /** Lower case, used in storage. Never changes once released. */
  id: string;
  /** One or two characters, such as 大 */
  name: string;
  /** What else is different, in a few characters, such as 10 顆 */
  note: string;
  /** The board at the start of a game, small enough to choose from */
  Picture: React.FC<{ size: number }>;
}

export interface GameDefinition<S = unknown, A = unknown> {
  /** Lower case, used in storage. Never changes once released. */
  id: string;
  /** Two or three characters, such as 跳棋 */
  name: string;
  /** The usual number of players first; 3 is always among them */
  playerCounts: (2 | 3)[];
  /**
   * Boards to choose from on the page with the seats, the usual one first. Left out when there is
   * only one. The state says which one it is played on.
   */
  variants?: GameVariant[];
  /** Id of the variant a state is played on; needed together with `variants` */
  variantOf?(state: S): string;
  /** Raise when saved states of older versions can no longer be read */
  version: number;
  /** People passing one phone must not see each other's side: the app covers it between turns */
  hasSecrets: boolean;

  engine: GameEngine<S, A>;
  /** Gets only `viewFor(state, player)`, so a computer cannot peek. */
  chooseAction(view: S, player: number, level: Level, options: ThinkingOptions): A;

  describePlayer(state: S, player: number): PlayerCard;
  /**
   * Everybody reads it, so it never tells what somebody hides. `before` may be a view, on phones
   * that only get to see their own.
   */
  describeAction(before: S, player: number, action: A): ActionNote;
  /**
   * Only for boards that take their time to show an action, such as pieces that slide. One played
   * by hand on this phone may need less, because the board showed a part of it already.
   */
  showingOf?(before: S, player: number, action: A, isByHand: boolean): Showing;

  /** Picture for the menu, readable at 56 dp */
  Emblem: React.FC<{ size: number }>;
  Board: React.FC<BoardProps<S, A>>;
  /** How to play. The app shows it as cards to swipe through, also before the first game. */
  rules(playerCount: number, variant?: string): GameRules;
  /** Shown by a press on a player's card, such as what they took. Left out if there is no more. */
  PlayerDetail?: React.FC<{ state: S; player: number }>;
}
