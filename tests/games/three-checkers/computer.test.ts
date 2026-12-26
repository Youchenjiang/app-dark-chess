import { chooseAction } from '../../../src/games/three-checkers/computer';
import { State, countSteps, engine } from '../../../src/games/three-checkers/engine';
import { PlayerCount, SIZES, getStar } from '../../../src/games/three-checkers/star';
import type { Level } from '../../../src/games/types';
import { createRandom } from '../checkGame';

const { holes: HOLES, sides: SIDES } = getStar('standard');
const begin = (count: number) => engine.start(count, () => 0, 'standard');

const options = (seed = 1, isPastDeadline = () => false) => ({
  random: createRandom(seed),
  isPastDeadline,
  recent: [],
});

/** Plays a whole game and returns its last position */
function playGame(levels: Level[], seed: number, size: string): State {
  const thinking = options(seed);
  let state = engine.start(levels.length, thinking.random, size);
  while (!engine.result(state)) {
    const { turn } = state;
    state = engine.apply(state, turn, chooseAction(state, turn, levels[turn], thinking));
  }
  return state;
}

describe('computer', () => {
  it.each<[Level[], number]>([
    [['hard', 'normal', 'normal'], 5],
    [['normal', 'easy', 'easy'], 5],
    [['hard', 'normal'], 5],
  ])('should win more often as %j', (levels, games) => {
    const size = 'standard';
    let wins = 0;
    for (let seed = 1; seed <= games; seed++) {
      const { winner, reason } = engine.result(playGame(levels, seed, size))!;
      expect(reason).toBe('全部到家');
      if (winner === 0) wins++;
    }
    expect(wins).toBeGreaterThan(games / 2);
  });

  it.each(SIZES)('should bring every level home on the %s board', size => {
    for (const levels of [
      ['hard', 'normal', 'easy'],
      ['easy', 'hard'],
    ] as Level[][]) {
      const state = playGame(levels, 2, size);
      expect(engine.result(state)?.reason).toBe('全部到家');
      expect(state.movesLeft).toBeGreaterThan(0);
    }
  });

  it.each<Level>(['easy', 'normal', 'hard'])('should not change the view at level %s', level => {
    const state = begin(3);
    const copy = JSON.stringify(state);
    chooseAction(state, 0, level, options());
    expect(JSON.stringify(state)).toBe(copy);
  });

  it.each<PlayerCount>([2, 3])('should take the move that wins, with %i players', count => {
    const { goalHoles, goalTip, homeHoles } = SIDES[count][0];
    const front = goalHoles.find(hole => Math.abs(HOLES[hole].y) === 5)!;
    const outside = HOLES.find(
      h => h.corner === null && Math.abs(h.x - HOLES[front].x) <= 1 && h.y === HOLES[front].y + 1
    )!.index;
    const pieces: State['pieces'] = HOLES.map(() => null);
    goalHoles.forEach(hole => (pieces[hole] = 0));
    pieces[front] = null;
    pieces[outside] = 0;
    pieces[homeHoles[5]] = 1;
    const state: State = { playerCount: count, size: 'standard', pieces, turn: 0, movesLeft: 90 };
    expect(goalTip).not.toBe(front);
    const move = chooseAction(state, 0, 'hard', options());
    expect(engine.result(engine.apply(state, 0, move))?.winner).toBe(0);
  });

  it('should still beat somebody who keeps four pieces at home for good', () => {
    const thinking = options(3);
    let state = begin(2);
    const { homeHoles, goalTip } = SIDES[2][1];
    const kept = homeHoles.slice(0, 4);
    while (!engine.result(state)) {
      const moves = engine.legalActions(state, 1).filter(({ from }) => !kept.includes(from));
      const move =
        state.turn === 0
          ? chooseAction(state, 0, 'normal', thinking)
          : moves[Math.floor(thinking.random() * moves.length)];
      state = engine.apply(state, state.turn, move);
    }
    expect(kept.every(hole => state.pieces[hole] === 1)).toBe(true);
    expect(goalTip).not.toBe(kept[0]);
    expect(engine.result(state)).toEqual({ winner: 0, reason: '全部到家' });
  });

  it('should stop thinking at the deadline, and still play forward', () => {
    let state = begin(3);
    const before = countSteps(state, 0);
    for (let turn = 0; turn < 9; turn++) {
      const move = chooseAction(
        state,
        state.turn,
        'hard',
        options(1, () => true)
      );
      state = engine.apply(state, state.turn, move);
    }
    expect(countSteps(state, 0)).toBeLessThan(before);
  });

  it('should keep the best plan so far when time runs out halfway', () => {
    let asked = 0;
    const state = begin(3);
    const move = chooseAction(
      state,
      0,
      'hard',
      options(1, () => ++asked > 12)
    );
    expect(engine.legalActions(state, 0)).toContainEqual(move);
  });

  it('should play on where a move would shut in its only free piece', () => {
    const { goalHoles } = SIDES[3][0];
    const pieces: State['pieces'] = HOLES.map(() => null);
    goalHoles.forEach(hole => (pieces[hole] = 1));
    const front = goalHoles[goalHoles.length - 1];
    pieces[front] = null;
    pieces[HOLES.find(h => h.y === HOLES[front].y + 1 && h.x === HOLES[front].x)!.index] = 0;
    const state: State = { playerCount: 3, size: 'standard', pieces, turn: 0, movesLeft: 90 };
    const move = chooseAction(state, 0, 'hard', options());
    expect(engine.legalActions(state, 0)).toContainEqual(move);
  });

  it('should move at the easy level even when every move leads back', () => {
    const pieces: State['pieces'] = HOLES.map(() => null);
    pieces[SIDES[3][0].goalTip] = 0;
    const state: State = { playerCount: 3, size: 'standard', pieces, turn: 0, movesLeft: 90 };
    const move = chooseAction(state, 0, 'easy', options());
    expect(engine.legalActions(state, 0)).toContainEqual(move);
  });
});
