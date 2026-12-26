import { chooseAction } from '../../../src/games/three-reversi/computer';
import { ReversiState, engine } from '../../../src/games/three-reversi/engine';
import type { Level } from '../../../src/games/types';
import { createRandom } from '../checkGame';

const never = () => false;

function position(rows: string[], turn: number, playerCount: number): ReversiState {
  const size = playerCount === 2 ? 8 : 9;
  const text = rows
    .map(row => row.padEnd(size, '.'))
    .join('')
    .padEnd(size * size, '.');
  return { playerCount, stones: [...text].map(c => 'ABC'.indexOf(c)), turn, last: null };
}

/** Wins of a computer of one level against others of another, taking every seat in turn */
function playAgainst(level: Level, other: Level, playerCount: number, games: number): number {
  const random = createRandom(3);
  let wins = 0;
  for (let game = 0; game < games; game++) {
    const seat = game % playerCount;
    let state = engine.start(playerCount, random);
    while (state.turn !== null) {
      const player = state.turn;
      const thinks = player === seat ? level : other;
      const action = chooseAction(state, player, thinks, { random, isPastDeadline: never });
      state = engine.apply(state, player, action);
    }
    if (engine.result(state)!.winner === seat) wins++;
  }
  return wins;
}

describe('three-colour Reversi computer', () => {
  it.each<Level>(['normal', 'hard'])('should take a corner when it can on %s', level => {
    const state = position(['.BA', '', '', 'A.CB', '', '....BBBBC', '', 'A'], 0, 3);
    const action = chooseAction(state, 0, level, { random: () => 0.5, isPastDeadline: never });
    expect(action).toEqual({ cell: 0 });
  });

  it('should take the most stones on easy', () => {
    const state = position(['.BA', '', 'ABBBB'], 0, 2);
    const action = chooseAction(state, 0, 'easy', { random: () => 0, isPastDeadline: never });
    expect(action).toEqual({ cell: 2 * 8 + 5 });
  });

  it('should answer when there is only one place to go', () => {
    const state = position(['AB'], 0, 3);
    const action = chooseAction(state, 0, 'hard', { random: () => 0, isPastDeadline: never });
    expect(action).toEqual({ cell: 2 });
  });

  it.each([2, 3])('should answer at once past the deadline with %i players', count => {
    let state = engine.start(count, () => 0);
    const random = createRandom(5);
    while (state.turn !== null) {
      const action = chooseAction(state, state.turn, 'hard', {
        random,
        isPastDeadline: () => true,
      });
      state = engine.apply(state, state.turn, action);
    }
    expect(engine.result(state)).not.toBeNull();
  });

  it('should not hide a fault while looking ahead', () => {
    const isPastDeadline = () => {
      throw new Error('broken clock');
    };
    const think = () =>
      chooseAction(
        engine.start(2, () => 0),
        0,
        'hard',
        { random: () => 0, isPastDeadline }
      );
    expect(think).toThrow('broken clock');
  });

  it('should get stronger from level to level', () => {
    expect(playAgainst('hard', 'normal', 2, 10)).toBeGreaterThanOrEqual(8);
    // Against two of its own kind a third would be even
    expect(playAgainst('normal', 'easy', 3, 30)).toBeGreaterThanOrEqual(20);
    expect(playAgainst('hard', 'normal', 3, 30)).toBeGreaterThanOrEqual(15);
  });
});
