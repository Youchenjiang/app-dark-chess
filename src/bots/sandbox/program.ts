/**
 * Stands in front of a pasted program in its worker, on one single line, so that the lines of
 * the program are easily counted. The program could change anything in here; nothing that
 * matters relies on this file.
 */

import type { OpenTurn } from '../format';
import { findOpenGame } from '../games';
import { createLookingTurn } from '../referee';
import { findLine } from './lines';
import type { FromProgram, ToProgram } from './messages';

type Play = (turn: unknown) => unknown;

const scope = globalThis as unknown as {
  __seat: (play: Play | null) => void;
  onmessage: ((event: MessageEvent) => void) | null;
};

const waiting: MessagePort[] = [];
let sit: ((port: MessagePort) => void) | null = null;
scope.onmessage = event => {
  scope.onmessage = null;
  if (sit) sit(event.ports[0]);
  else waiting.push(event.ports[0]);
};

function toMessage(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  return error.name === 'Error' ? error.message : `${error.name}: ${error.message}`;
}

/** Called right after the program, with its play function if it has one */
scope.__seat = play => {
  sit = port => {
    const send = (message: FromProgram) => port.postMessage(message);
    let begun: Extract<ToProgram, { type: 'begin' }> | null = null;

    port.onmessage = async ({ data }: MessageEvent<ToProgram>) => {
      if (data.type === 'begin') {
        begun = data;
        send({ type: 'ready', number: 0 });
        return;
      }
      const { number, turn, view } = data;
      try {
        if (!play) throw new Error('找不到 play 函式');
        const answer = await play(createProgramTurn(turn, view));
        send({ type: 'answer', number, answer: simplify(answer) });
      } catch (error) {
        const line = error instanceof Error ? findLine(error.stack) : null;
        send({ type: 'error', number, message: toMessage(error), line });
      }
    };

    const createProgramTurn = (turn: OpenTurn, view: unknown) => {
      const { gameId, players, map } = begun!;
      const { you, step, last } = turn;
      const game = findOpenGame(gameId)!;
      const after = game.canLookAhead
        ? createLookingTurn(game, players, view, you, step, last).after
        : () => {
            throw new Error(`${game.name}看不到別人的棋，不能先試走`);
          };
      return Object.assign(Object.create({ after }), turn, { map });
    };
  };
  if (waiting.length > 0) sit(waiting[0]);
};

/** Moves carry nothing that cannot be sent, but a program may hand back something of its own */
function simplify(answer: unknown): unknown {
  if (typeof answer === 'number') return answer;
  if (typeof answer !== 'object' || answer === null) return null;
  const { id, from, to, flip, place, layout } = answer as Record<string, unknown>;
  return { id, from, to, flip, place, layout };
}
