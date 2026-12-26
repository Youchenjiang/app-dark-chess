/**
 * A player that is a program of its own, in any language. It reads a line of JSON from standard
 * input and writes its answer as a line to standard output.
 *
 * To it:   {"type":"begin","version":1,"game":…,"players":…,"you":…,"map":…}   no answer
 *          {"type":"turn", …everything in an OpenTurn}                          answer a move
 *          {"type":"end","outcome":"win"|"draw"|"loss"|"foul","reason":…}       no answer
 * From it: 3, or {"id":3}, or the move itself
 *
 * It is the user's own program on the user's own computer, so nothing holds it back here.
 */

import { ChildProcess, spawn } from 'child_process';
import { createInterface } from 'readline';
import { VERSION } from '../format';
import { Foul } from '../referee';
import type { Challenger, GameReport } from '../series';

export interface CommandPlayer extends Challenger {
  end(report: GameReport): void;
  close(): void;
}

export function createCommandPlayer(
  command: string,
  args: string[],
  limitMs: number
): CommandPlayer {
  let child: ChildProcess | null = null;
  let hear: ((line: string | null) => void) | null = null;

  const start = () => {
    const started = spawn(command, args, { stdio: ['pipe', 'pipe', 'inherit'] });
    child = started;
    const gone = () => {
      if (child !== started) return;
      child = null;
      hear?.(null);
    };
    started.on('error', gone);
    started.on('exit', gone);
    started.stdin!.on('error', () => {}); // It ended while something was on the way
    createInterface({ input: started.stdout! }).on('line', line => {
      if (child === started && line.trim() !== '') hear?.(line);
    });
  };
  const say = (message: object) => child?.stdin!.write(`${JSON.stringify(message)}\n`);
  const close = () => {
    const last = child;
    child = null;
    last?.kill();
  };

  return {
    begin(game, players, you) {
      if (!child) start();
      const map = game.map(players);
      say({ type: 'begin', version: VERSION, game: game.id, players, you, map });
    },
    answer: turn =>
      new Promise((resolve, reject) => {
        const fail = (message: string) => {
          clearTimeout(timer);
          hear = null;
          reject(new Foul(message));
        };
        const timer = setTimeout(() => {
          close(); // Whatever it still says would be taken for the next answer
          fail(`想太久，超過 ${limitMs / 1000} 秒`);
        }, limitMs);
        hear = line => {
          if (line === null) return fail('程式沒開起來，或中途停了');
          try {
            const answer = JSON.parse(line);
            clearTimeout(timer);
            hear = null;
            return resolve(answer);
          } catch {
            return fail(`看不懂這一行：${line.slice(0, 80)}`);
          }
        };
        if (child) say({ type: 'turn', ...turn });
        else fail('程式沒開起來，或中途停了');
      }),
    end: ({ outcome, reason }) => say({ type: 'end', outcome, reason }),
    close,
  };
}
