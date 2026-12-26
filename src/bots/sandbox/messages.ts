/**
 * What the parts of the sandbox say to each other
 *
 * The page makes a frame that the browser treats as a stranger: no origin, no network. In it run
 * pairs of workers. The referee holds the game and the app's computers; the program somebody
 * pasted sits alone in the other one and hears nothing but its own turns. They share one
 * channel, and the frame can put an end to either at any time.
 */

import type { Level } from '../../games/types';
import type { Character } from '../character';
import type { OpenMap, OpenTurn } from '../format';
import type { GameReport } from '../series';

export interface SeriesRequest {
  code: string;
  /** Habits to play by instead of the program */
  character?: Character;
  gameId: string;
  players: number;
  level: Level;
  games: number;
  /** Games played side by side */
  lanes: number;
}

/** What went wrong, for the person who wrote the program and for the AI that is to mend it */
export interface Mistake {
  message: string;
  /** Line of the pasted program, from 1, when it is known */
  line: number | null;
  /** The turn it was thinking about */
  turn: OpenTurn | null;
}

/** A position to draw, as the person watching may see it */
export interface Snapshot {
  gameId: string;
  players: number;
  seat: number;
  cells: OpenTurn['cells'];
  counts?: OpenTurn['counts'];
  sides: OpenTurn['sides'];
  /** Cells the latest move touched */
  marks: number[];
}

export type FromFrame =
  | { type: 'ready' }
  | { type: 'game'; report: GameReport; mistake: Mistake | null }
  | { type: 'snapshot'; snapshot: Snapshot }
  | { type: 'done' };

export type ToFrame = { type: 'start'; request: SeriesRequest } | { type: 'stop' };

export type ToReferee =
  | { type: 'play'; request: SeriesRequest; gameNumber: number; shows: boolean; port: MessagePort }
  /** The program did not even load */
  | { type: 'broken'; message: string; line: number | null };

export type FromReferee =
  | { type: 'game'; report: GameReport; mistake: Mistake | null }
  | { type: 'snapshot'; snapshot: Snapshot };

export type ToProgram =
  | { type: 'begin'; gameId: string; players: number; map: OpenMap }
  | { type: 'turn'; number: number; turn: OpenTurn; view: unknown };

/** Anything at all may come from there, whatever this says */
export type FromProgram =
  | { type: 'ready'; number: 0 }
  | { type: 'answer'; number: number; answer: unknown }
  | { type: 'error'; number: number; message: string; line: number | null };
