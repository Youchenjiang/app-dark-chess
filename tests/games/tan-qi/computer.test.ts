import type { Level } from '../../../src/games/types';
import { chooseAction } from '../../../src/games/tan-qi/computer';
import { Action, State, engine, isLiningUp } from '../../../src/games/tan-qi/engine';
import type { Spot } from '../../../src/games/tan-qi/physics';
import { createRandom } from '../checkGame';

const options = (seed: number, isPastDeadline = () => false) => ({
  random: createRandom(seed),
  isPastDeadline,
  recent: [],
});

function position(places: Record<number, Spot>): State {
  const spots = Array.from({ length: 15 }, (_, piece) => places[piece] ?? null);
  const kinds = spots.map((_, piece) => piece % 5);
  const start = engine.start(3, () => 0);
  return { ...start, ready: [true, true, true], spots, kinds, round: 2, count: 3 };
}

const winnerOf = (levels: Level[], seed: number) => {
  const random = createRandom(seed);
  let state = engine.start(levels.length, random);
  while (!engine.result(state)) {
    const [player] = engine.playersToAct(state);
    const action = chooseAction(state, player, levels[player], { ...options(0), random });
    state = engine.apply(state, player, action);
  }
  return engine.result(state)!.winner;
};

describe('The computer', () => {
  it('should put its pieces in place in different ways', () => {
    const start = engine.start(3, () => 0);
    const chosen = [1, 2, 3, 4, 5, 6].map(seed =>
      chooseAction(start, 1, 'hard', options(seed * 1e8))
    );
    chosen.forEach(action => expect(isLiningUp(action)).toBe(true));
    expect(new Set(chosen.map(action => JSON.stringify(action))).size).toBeGreaterThan(1);
  });

  it('should push somebody off when it can', () => {
    const state = position({ 0: [0, 0], 5: [0, -880], 6: [400, 0], 10: [-400, 300] });
    const pushed = [1, 2, 3, 4, 5].filter(seed => {
      const action = chooseAction(state, 0, 'hard', options(seed));
      const { spots } = engine.apply(state, 0, action);
      return [5, 6, 10].some(piece => spots[piece] === null);
    });
    expect(pushed.length).toBeGreaterThanOrEqual(4);
  });

  it('should answer at once when there is no time', () => {
    const state = position({ 0: [0, 0], 5: [0, -880], 10: [-400, 300] });
    const action: Action = chooseAction(
      state,
      0,
      'hard',
      options(1, () => true)
    );
    expect(engine.isAllowed!(state, 0, action)).toBe(true);
  });

  it('should win more often the harder it is', () => {
    const wins = (own: Level, other: Level) =>
      Array.from({ length: 24 }, (_, i) =>
        i % 2 === 0 ? winnerOf([own, other], i + 1) === 0 : winnerOf([other, own], i + 1) === 1
      ).filter(Boolean).length;
    expect(wins('normal', 'easy')).toBeGreaterThan(15);
    expect(wins('hard', 'easy')).toBeGreaterThan(18);
  });
});
