import {
  Action,
  HORSES,
  State,
  TURNS_PER_PLAYER,
  engine,
  findTarget,
  isTriple,
} from '../../../src/games/da-ma/engine';
import { HOME, LAST_PLACE, SPOTS, START, STATIONS } from '../../../src/games/da-ma/path';
import { createRandom } from '../checkGame';
import { put } from './positions';

const move = (from: number, die: number): Action => ({ kind: 'move', from, die });
const THROW: Action = { kind: 'throw' };
const waiting = [0, 0, 0, 0];

/** A state whose next throw is as asked */
function aboutToThrow(state: State, isWanted: (dice: number[]) => boolean): State {
  for (let seed = 0; ; seed++) {
    const next = engine.apply({ ...state, seed }, state.turn, THROW);
    if (isWanted(next.lastThrow!.dice)) return { ...state, seed };
  }
}

describe('road of 打馬', () => {
  it('should wind through 40 different squares, each beside the last', () => {
    const road = SPOTS.slice(1);
    expect(road).toHaveLength(LAST_PLACE);
    expect(new Set(road.map(({ column, row }) => `${column},${row}`)).size).toBe(LAST_PLACE);
    road.slice(1).forEach(({ column, row }, i) => {
      expect(Math.abs(column - road[i].column) + Math.abs(row - road[i].row)).toBe(1);
    });
  });
});

describe('rules of 打馬', () => {
  it('should start with all horses waiting and a player drawn by lot', () => {
    const starters = [1, 2, 3, 4, 5, 6, 7, 8].map(seed => {
      const state = engine.start(3, createRandom(seed * 5e8));
      expect(state.horses.map(places => places[START])).toEqual([HORSES, HORSES, HORSES]);
      expect(engine.legalActions(state, state.turn)).toEqual([THROW]);
      expect(engine.legalActions(state, (state.turn + 1) % 3)).toEqual([]);
      return state.turn;
    });
    expect(new Set(starters).size).toBe(3);
  });

  it('should throw every number equally often', () => {
    const seen = Array<number>(7).fill(0);
    let state = engine.start(3, createRandom(5));
    for (let i = 0; i < 6000; i++) {
      state = engine.apply({ ...state, left: [], turnsLeft: 9 }, state.turn, THROW);
      state.lastThrow!.dice.forEach(die => seen[die]++);
    }
    expect(seen[0]).toBe(0);
    seen.slice(1).forEach(times => expect(Math.abs(times - 3000)).toBeLessThan(200));
  });

  it('should give the same throw again after an undo, and never let one be undone', () => {
    const before = engine.start(3, createRandom(3));
    expect(engine.apply(before, before.turn, THROW)).toEqual(
      engine.apply(before, before.turn, THROW)
    );
    expect(engine.revealed(before, THROW)).toBe(true);
    expect(engine.revealed(before, move(0, 3))).toBe(false);
  });

  it('should hide from everyone where the next throws come from', () => {
    const state = engine.start(3, createRandom(3));
    const other = { ...state, seed: state.seed + 1 };
    expect(engine.viewFor(state, 0)).toEqual(engine.viewFor(other, 0));
    expect(engine.viewFor(state, null)).toEqual(engine.viewFor(other, null));
  });

  it('should move one horse with each die, the same one or another', () => {
    let state = put([[0, 0, 0, 10], waiting, waiting], { left: [5, 3, 3] });
    expect(engine.legalActions(state, 0)).toEqual([
      move(0, 5),
      move(0, 3),
      move(10, 5),
      move(10, 3),
    ]);
    state = engine.apply(state, 0, move(10, 3));
    expect(state.left).toEqual([5, 3]);
    expect(state.horses[0][13]).toBe(1);
    state = engine.apply(state, 0, move(13, 5));
    expect(state.horses[0][18]).toBe(1);
    state = engine.apply(state, 0, move(0, 3));
    expect(state.horses[0][3]).toBe(1);
    expect(state.horses[0][START]).toBe(2);
    expect([state.turn, state.left]).toEqual([1, []]);
  });

  it('should send a single horse back and give another throw', () => {
    let state = put([[10, 0, 0, 0], [12, 20, 0, 0], waiting], { left: [2] });
    state = engine.apply(state, 0, move(10, 2));
    expect(state.horses[1][12]).toBe(0);
    expect(state.horses[1][START]).toBe(3);
    expect(state.lastMove).toEqual({ player: 0, from: 10, to: 12, knocked: 1, moment: 1 });
    expect([state.turn, state.left]).toEqual([0, []]);
    expect(state.lost).toEqual([0, 1, 0]);
    expect(engine.apply({ ...state, turn: 1 }, 1, THROW).lost).toEqual([0, 0, 0]);
    expect(engine.legalActions(state, 0)).toEqual([THROW]);
    // Only one more, not one for ever
    expect(state.throwsAgain).toBe(false);
  });

  it('should not let anyone reach or pass two together, except their own', () => {
    const { horses } = put([[10, 0, 0, 0], [12, 12, 0, 0], waiting]);
    expect(findTarget(horses, 0, 10, 1)).toBe(11);
    expect(findTarget(horses, 0, 10, 2)).toBeNull();
    expect(findTarget(horses, 0, 10, 3)).toBeNull();
    expect(findTarget(horses, 1, 12, 3)).toBe(15);
    expect(findTarget(horses, 1, 0, 6)).toBe(6);
  });

  it('should let everybody rest at a station', () => {
    const state = put(
      [
        [6, 0, 0, 0],
        [8, 0, 0, 0],
        [8, 8, 0, 0],
      ],
      { left: [2, 3] }
    );
    expect(findTarget(state.horses, 0, 6, 3)).toBe(9);
    const after = engine.apply(state, 0, move(6, 2));
    expect(after.horses.map(places => places[STATIONS[0]])).toEqual([1, 1, 2]);
    expect(after.throwsAgain).toBe(false);
  });

  it('should take a horse home without an exact throw, and never out again', () => {
    const { horses } = put([[39, HOME, 0, 0], waiting, waiting]);
    expect(findTarget(horses, 0, 39, 2)).toBe(HOME);
    expect(findTarget(horses, 0, 39, 6)).toBe(HOME);
    expect(findTarget(horses, 0, HOME, 1)).toBeNull();
    expect(findTarget(horses, 0, 20, 1)).toBeNull();
  });

  it('should give another throw for three alike', () => {
    expect(isTriple([4, 4, 4])).toBe(true);
    expect(isTriple([4, 4, 3])).toBe(false);
    expect(isTriple([])).toBe(false);
    const alike = aboutToThrow(put([waiting, waiting, waiting]), isTriple);
    let state = engine.apply(alike, 0, THROW);
    for (let i = 0; i < 3; i++) state = engine.apply(state, 0, engine.legalActions(state, 0)[0]);
    expect([state.turn, state.left, state.throwsAgain]).toEqual([0, [], false]);
  });

  it('should pass the turn on when no die can be used', () => {
    const wall = [1, 1, 2, 2];
    const state = put([waiting, wall, waiting]);
    const after = engine.apply(state, 0, THROW);
    expect(after.lastThrow!.dice).toHaveLength(3);
    expect(after.left).toEqual([]);
    if (!isTriple(after.lastThrow!.dice)) expect(after.turn).toBe(1);
    // The dice left over are lost too
    const stuck = engine.apply(
      put([[0, 0, 0, 38], [1, 1, 2, 2], waiting], { left: [3, 4] }),
      0,
      move(38, 3)
    );
    expect([stuck.turn, stuck.left]).toEqual([1, []]);
    expect(stuck.turnsLeft).toBe(TURNS_PER_PLAYER * 3 - 1);
  });

  it('should end when one player has all horses home', () => {
    const state = put([[40, HOME, HOME, HOME], waiting, waiting], { left: [1, 5, 6] });
    const after = engine.apply(state, 0, move(40, 1));
    expect(engine.result(state)).toBeNull();
    expect(engine.result(after)).toEqual({ winner: 0, reason: '4 匹都到終點' });
    expect(engine.playersToAct(after)).toEqual([]);
    expect(engine.legalActions(after, 0)).toEqual([]);
    expect(engine.isOut(after, 1)).toBe(false);
    expect(() => engine.apply(after, 0, move(40, 1))).toThrow();
  });

  it('should count horses at home, then steps, once the turns are used up', () => {
    const over = { turnsLeft: 0 };
    const winnerOf = (stands: number[][]) => engine.result(put(stands, over))!.winner;
    expect(winnerOf([[HOME, 0, 0, 0], [40, 40, 40, 0], waiting])).toBe(0);
    expect(winnerOf([[HOME, 0, 0, 1], [HOME, 0, 0, 2], waiting])).toBe(1);
    expect(winnerOf([[5, 0, 0, 0], [2, 3, 0, 0], waiting])).toBeNull();
  });

  it('should refuse what is not allowed', () => {
    const state = put([[10, 0, 0, 0], waiting, waiting], { left: [2] });
    expect(() => engine.apply(state, 1, move(0, 2))).toThrow();
    expect(() => engine.apply(state, 0, THROW)).toThrow();
    expect(() => engine.apply(state, 0, move(10, 3))).toThrow();
    expect(() => engine.apply(state, 0, move(11, 2))).toThrow();
    expect(() => engine.apply({ ...state, left: [] }, 0, move(10, 2))).toThrow();
  });
});
