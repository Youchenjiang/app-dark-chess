import { chooseAction } from '../../../src/games/da-ma/computer';
import { Action, State, engine } from '../../../src/games/da-ma/engine';
import { HOME } from '../../../src/games/da-ma/path';
import type { Level } from '../../../src/games/types';
import { createRandom } from '../checkGame';
import { put } from './positions';

const waiting = [0, 0, 0, 0];
const choose = (state: State, level: Level = 'hard', isPastDeadline = () => false): Action =>
  chooseAction(engine.viewFor(state, state.turn), state.turn, level, {
    random: createRandom(1),
    isPastDeadline,
    recent: [],
  });

describe('computer of 打馬', () => {
  it('should throw when it has to, and take the only move there is', () => {
    expect(choose(put([waiting, waiting, waiting]))).toEqual({ kind: 'throw' });
    const last = put([[38, HOME, HOME, HOME], waiting, waiting], { left: [1] });
    expect(choose(last)).toEqual({ kind: 'move', from: 38, die: 1 });
  });

  it('should win when it can', () => {
    const state = put([[37, 40, HOME, HOME], [39, HOME, HOME, HOME], waiting], { left: [1, 4] });
    expect(choose(state)).toEqual({ kind: 'move', from: 37, die: 4 });
  });

  it('should send a leading horse back', () => {
    const state = put([[27, 5, 0, 0], [30, 0, 0, 0], waiting], { left: [3] });
    expect(choose(state)).toEqual({ kind: 'move', from: 27, die: 3 });
  });

  it('should bring a horse in danger to another one', () => {
    const state = put([[33, 35, 9, 0], [29, 28, 27, 0], waiting], { left: [2] });
    expect(choose(state)).toEqual({ kind: 'move', from: 33, die: 2 });
  });

  it('should answer at once when time is up', () => {
    const state = put([[10, 5, 3, 0], waiting, waiting], { left: [1, 2, 3] });
    expect(engine.legalActions(state, 0)).toContainEqual(choose(state, 'hard', () => true));
    expect(engine.legalActions(state, 0)).toContainEqual(choose(state, 'easy'));
  });

  it('should be better on a higher level', () => {
    const winsOf = (level: Level, others: Level) => {
      let wins = 0;
      for (let game = 0; game < 45; game++) {
        const random = createRandom(game * 7919 + 1);
        const seat = game % 3;
        let state = engine.start(3, random);
        while (engine.result(state) === null) {
          const { turn } = state;
          const options = { random, isPastDeadline: () => false, recent: [] };
          const action = chooseAction(state, turn, turn === seat ? level : others, options);
          state = engine.apply(state, turn, action);
        }
        if (engine.result(state)!.winner === seat) wins++;
      }
      return wins;
    };
    // An equal player would win 15
    expect(winsOf('hard', 'normal')).toBeGreaterThan(20);
    expect(winsOf('normal', 'easy')).toBeGreaterThan(25);
  });
});
