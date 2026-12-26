import { EXAMPLES } from '../../src/bots/examples';
import type { OpenTurn } from '../../src/bots/format';
import { OPEN_GAMES, findOpenGame } from '../../src/bots/games';
import { createLookingTurn } from '../../src/bots/referee';
import {
  cleanCode,
  countLinesBefore,
  findLine,
  toOwnLine,
  toWorkerText,
} from '../../src/bots/sandbox/lines';
import { GameReport, playGame, seatOf } from '../../src/bots/series';
import { createRandom } from '../games/checkGame';

const reversi = findOpenGame('three-reversi')!;
const base = { game: reversi, players: 3, level: 'easy' as const, seat: 1, thinkingMs: 5 };

describe('playGame', () => {
  it('should ask only for the moves of its own seat and report the end', async () => {
    const asked: number[] = [];
    let steps = 0;
    const report = await playGame(
      {
        answer(turn) {
          asked.push(turn.you);
          return turn.moves.length - 1;
        },
      },
      { ...base, random: createRandom(1), onStep: () => steps++ }
    );
    expect(new Set(asked)).toEqual(new Set([1]));
    expect(['win', 'draw', 'loss']).toContain(report.outcome);
    expect(report.outcome === 'win').toBe(report.winner === 1);
    expect(steps).toBe(report.steps + 1);
  });

  it('should count a wrong answer as a lost game, and say what was wrong', async () => {
    const random = createRandom(1);
    const report = await playGame({ answer: () => ({ place: 80 }) }, { ...base, random });
    expect(report).toMatchObject({ outcome: 'foul', winner: null, reason: '不能這樣走：place 80' });
  });

  it('should not hide a mistake of the app itself', async () => {
    const answer = () => {
      throw new TypeError('ours');
    };
    const game = playGame({ answer }, { ...base, random: createRandom(1) });
    await expect(game).rejects.toThrow('ours');
  });

  it('should seat a player everywhere in turn', () => {
    expect([0, 1, 2, 3, 4].map(game => seatOf(game, 3))).toEqual([0, 1, 2, 0, 1]);
  });

  it('should end a game that goes nowhere as a draw', async () => {
    const game = { ...reversi, mostSteps: 10 };
    const options = { ...base, game, random: createRandom(1) };
    const report = await playGame({ answer: () => 0 }, options);
    expect(report).toMatchObject({ outcome: 'draw', steps: 10 });
  });
});

describe.each(EXAMPLES)('example $name', ({ code }) => {
  it.each(OPEN_GAMES.map(game => [game.id, game] as const))('should play %s', async (_id, game) => {
    const [players] = game.playerCounts;
    const play = new Function(`${code}; return play;`)() as (turn: unknown) => unknown;
    const reports: GameReport[] = [];
    for (let i = 0; i < 2; i++) {
      const seat = seatOf(i, players);
      const answer = (turn: OpenTurn, view: unknown) =>
        play(
          game.canLookAhead
            ? createLookingTurn(game, players, view, turn.you, turn.step, turn.last)
            : turn
        );
      const options = { game, players, seat, level: 'easy' as const, thinkingMs: 5 };
      reports.push(await playGame({ answer }, { ...options, random: createRandom(i + 1) }));
    }
    expect(reports.filter(report => report.outcome === 'foul')).toEqual([]);
  });
});

describe('pasted text', () => {
  it('should be taken out of what an AI wrote around it', () => {
    expect(cleanCode('Sure!\n```js\nfunction play(t) {}\n```\nEnjoy')).toBe(
      'function play(t) {}\n'
    );
    expect(cleanCode('export default function play() {}\nexport const a = 1;')).toBe(
      'function play() {}\nconst a = 1;'
    );
    expect(cleanCode('const exported = 1;')).toBe('const exported = 1;');
  });

  it('should keep its own line numbers', () => {
    const before = 'first\nsecond';
    const linesBefore = countLinesBefore(before);
    expect(toWorkerText(before, 'one\ntwo').split('\n')[linesBefore]).toBe('one');
    const stack = 'Error: x\n    at play (blob:null/ab-1:4:7)\n    at blob:null/ab-1:1:99';
    expect(findLine(stack, linesBefore)).toBe(2);
    expect(findLine('at blob:null/ab-1:2:99', linesBefore)).toBeNull();
    expect(findLine(undefined, linesBefore)).toBeNull();
    expect(toOwnLine(3, linesBefore)).toBe(1);
    expect(toOwnLine(2, linesBefore)).toBeNull();
    expect(toOwnLine(undefined, linesBefore)).toBeNull();
  });
});
