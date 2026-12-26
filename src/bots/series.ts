/**
 * Many games in a row between one player from outside and the app's own computers
 * Pure TypeScript - NO React dependencies
 */

import type { Level } from '../games/types';
import { Character, chooseByCharacter } from './character';
import type { OpenTurn } from './format';
import type { OpenGame } from './openGame';
import { Foul, Referee } from './referee';

/** Thinking time of the app's computers per move while many games are played */
export const SERIES_THINKING_MS = 40;

export interface Challenger {
  /** Called once per game, before its first move */
  begin?(game: OpenGame, players: number, you: number): void | Promise<void>;
  /** The answer to a turn; `view` is only for looking ahead and shows nothing more */
  answer(turn: OpenTurn, view: unknown): unknown;
}

/** Somebody's own computer, made of habits instead of a program */
export function createCharacterPlayer(character: Character, random: () => number): Challenger {
  const table: { game?: OpenGame; players?: number } = {};
  return {
    begin(game, players) {
      Object.assign(table, { game, players });
    },
    answer(turn, view) {
      const { game, players } = table as { game: OpenGame; players: number };
      return chooseByCharacter(game, players, view, turn, character, random);
    },
  };
}

export interface GameReport {
  seat: number;
  /** `foul`: the player from outside made a mistake that ended the game, and lost */
  outcome: 'win' | 'draw' | 'loss' | 'foul';
  winner: number | null;
  reason: string;
  steps: number;
}

interface Options {
  game: OpenGame;
  players: number;
  level: Level;
  /** Where the player from outside sits */
  seat: number;
  random: () => number;
  thinkingMs?: number;
  /** After every move, for whoever wants to show the game */
  onStep?(referee: Referee): void;
}

/** Everybody sits in every seat equally often: who goes first matters in most games */
export const seatOf = (gameNumber: number, players: number) => gameNumber % players;

export async function playGame(challenger: Challenger, options: Options): Promise<GameReport> {
  const { game, players, level, seat, random, onStep } = options;
  const { thinkingMs = SERIES_THINKING_MS } = options;
  const referee = new Referee(game, players, random);
  onStep?.(referee);
  try {
    await challenger.begin?.(game, players, seat);
    for (let player = referee.toAct; player !== null; player = referee.toAct) {
      if (player === seat) {
        const answer = await challenger.answer(referee.turnFor(seat), referee.viewFor(seat));
        referee.answer(seat, answer);
      } else {
        referee.playComputer(player, level, thinkingMs);
      }
      onStep?.(referee);
    }
  } catch (error) {
    if (!(error instanceof Foul)) throw error;
    const { message: reason } = error;
    return { seat, outcome: 'foul', winner: null, reason, steps: referee.step };
  }
  const { winner, reason } = referee.result!;
  const outcome = winner === null ? 'draw' : winner === seat ? 'win' : 'loss';
  return { seat, outcome, winner, reason, steps: referee.step };
}
