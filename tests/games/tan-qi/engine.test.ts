import {
  ARENA,
  Action,
  LAST_ROUND,
  State,
  engine,
  isFenced,
  radiusIn,
} from '../../../src/games/tan-qi/engine';
import { BLAST_RADIUS, Shot, Spot, simulate } from '../../../src/games/tan-qi/physics';
import { LINE_UPS, isLineUp } from '../../../src/games/tan-qi/places';

const [GENERAL, RIDER, ELEPHANT, CATAPULT, SOLDIER] = [0, 1, 2, 3, 4];
const OPEN = { radius: ARENA, isFenced: false };
const FENCED = { radius: ARENA, isFenced: true };

/** Only these pieces are left, in the second round, where one can fall */
function position(places: Record<number, Spot>, changes: Partial<State> = {}): State {
  const spots = Array.from({ length: 15 }, (_, piece) => places[piece] ?? null);
  const start = engine.start(3, () => 0);
  return { ...start, ready: [true, true, true], spots, round: 2, count: 3, ...changes };
}
const place = (n = 0): Action => ({ places: LINE_UPS[n].map(([x, y]): Spot => [x, y]) });
const shoot = (piece: number, dx: number, dy: number): Shot => ({ piece, dx, dy });
const at = (places: Record<number, Spot>) => position(places).spots;

describe('A shot', () => {
  it('should go further the harder it is pulled', () => {
    const [soft, hard] = [60, 120].map(
      dy => simulate(at({ [SOLDIER]: [0, 900] }), shoot(SOLDIER, 0, -dy), OPEN).spots[SOLDIER]!
    );
    expect(soft[1]).toBeLessThan(900);
    expect(hard[1]).toBeLessThan(soft[1]);
    expect(hard[0]).toBe(0);
  });

  it('should push the one it hits off the sand, and stop itself', () => {
    const { spots, events } = simulate(
      at({ [GENERAL]: [0, 0], 5: [600, 0] }),
      shoot(GENERAL, 200, 0),
      OPEN
    );
    expect(spots[5]).toBeNull();
    expect(spots[GENERAL]![0]).toBeLessThan(ARENA);
    expect(events.map(({ kind }) => kind)).toEqual(['knock', 'fall']);
  });

  it('should hardly move a heavy piece', () => {
    const push = (other: number) =>
      simulate(at({ [SOLDIER]: [0, 0], [other]: [400, 0] }), shoot(SOLDIER, 120, 0), OPEN).spots[
        other
      ]![0];
    expect(push(5 + ELEPHANT) - 400).toBeLessThan((push(5 + SOLDIER) - 400) / 3);
  });

  it('should fall off when it goes too far, but not over the fence', () => {
    const off = (ground: typeof OPEN) =>
      simulate(at({ [RIDER]: [0, 700] }), shoot(RIDER, 0, 200), ground).spots[RIDER];
    expect(off(OPEN)).toBeNull();
    expect(off(FENCED)![1]).toBeLessThan(ARENA);
  });

  it('should fly over others and push them apart where it lands', () => {
    const before = at({ [CATAPULT]: [0, 800], 5: [0, 400], 6: [0, -320], 10: [600, 600] });
    const { spots, events } = simulate(before, shoot(CATAPULT, 0, -120), OPEN);
    expect(spots[5]).toEqual([0, 400]);
    expect(spots[10]).toEqual([600, 600]);
    expect(spots[CATAPULT]).toEqual([0, -100]);
    expect(spots[6]![1]).toBeLessThan(-320 - BLAST_RADIUS / 2);
    expect(events[0].kind).toBe('land');
  });

  it('should push even the one it lands right on, and be gone when it lands outside', () => {
    const on = simulate(
      at({ [CATAPULT]: [0, 800], 5: [0, 50] }),
      shoot(CATAPULT, 0, -100),
      OPEN
    ).spots;
    expect(on[5]![1]).toBeLessThan(0);
    const out = simulate(at({ [CATAPULT]: [0, 800] }), shoot(CATAPULT, 0, 200), OPEN).spots;
    expect(out[CATAPULT]).toBeNull();
    const kept = simulate(at({ [CATAPULT]: [0, 800] }), shoot(CATAPULT, 0, 200), FENCED).spots;
    expect(kept[CATAPULT]).toEqual([0, 902]);
  });

  it('should tell two apart that stand on the same spot', () => {
    const spots = at({ [GENERAL]: [0, 0], 5: [0, 0] });
    const [own, other] = [0, 5].map(
      piece => simulate(spots, shoot(GENERAL, 0, -14), OPEN).spots[piece]!
    );
    expect((own[0] - other[0]) ** 2 + (own[1] - other[1]) ** 2).toBeGreaterThan(190 ** 2);
  });
});

describe('Putting pieces in place', () => {
  const start = engine.start(3, () => 0);

  it('should have ready-made ones that fit for three and for two', () => {
    LINE_UPS.forEach(places => {
      expect(isLineUp(places, 3, ARENA)).toBe(true);
      expect(isLineUp(places, 2, ARENA)).toBe(true);
    });
  });

  it('should let everybody do it in any order, and then begin', () => {
    expect(engine.playersToAct(start)).toEqual([0, 1, 2]);
    let state = engine.apply(start, 2, place(1));
    expect(engine.playersToAct(state)).toEqual([0, 1]);
    expect(engine.legalActions(state, 2)).toEqual([]);
    expect(() => engine.apply(state, 2, place())).toThrow();
    expect(() => engine.apply(state, 0, shoot(GENERAL, 0, -100))).toThrow();
    state = engine.apply(engine.apply(state, 0, place()), 1, place(2));
    expect(engine.playersToAct(state)).toEqual([0]);
    expect(state.spots.slice(0, 5)).toEqual(LINE_UPS[0]);
    expect(engine.legalActions(state, 1)).toEqual([]);
  });

  it('should refuse places outside the own part, on top of each other, or that are no places', () => {
    const change = (kind: number, spot: unknown) => ({
      places: LINE_UPS[0].map((old, i) => (i === kind ? spot : old)),
    });
    [[0, -300], [900, 100], [0, 950], [-280, 690], [0.5, 800], [0], null].forEach(spot =>
      expect(engine.isAllowed!(start, 0, change(GENERAL, spot))).toBe(false)
    );
    [null, 5, { places: [] }, { places: 5 }, { ...place(), more: 1 }].forEach(action =>
      expect(engine.isAllowed!(start, 0, action)).toBe(false)
    );
  });

  it('should show nobody how the others stand until all are ready', () => {
    const [one, other] = [1, 2].map(n => engine.apply(start, 1, place(n)));
    expect(one).not.toEqual(other);
    expect(engine.viewFor(one, 0)).toEqual(engine.viewFor(other, 0));
    expect(engine.viewFor(one, null)).toEqual(engine.viewFor(other, null));
    expect(engine.viewFor(one, 1)).toEqual(one);
  });
});

describe('Turns', () => {
  it('should have a fence until everybody has shot once', () => {
    let state = [0, 1, 2].reduce(
      (now, player) => engine.apply(now, player, place()),
      engine.start(3, () => 0.5)
    );
    expect(state.first).toBe(1);
    [1, 2, 0].forEach(player => {
      expect(isFenced(state)).toBe(true);
      expect(state.turn).toBe(player);
      state = engine.apply(state, player, shoot(player * 5 + RIDER, 0, 200));
    });
    expect(isFenced(state)).toBe(false);
    expect(state.spots).not.toContain(null);
  });

  it('should keep the fence for a second shot of whoever begins when there are two', () => {
    let state = [0, 1].reduce(
      (now, player) => engine.apply(now, player, place()),
      engine.start(2, () => 0)
    );
    [0, 1, 0].forEach(player => {
      expect(isFenced(state)).toBe(true);
      state = engine.apply(state, player, shoot(player * 5 + RIDER, 0, 200));
    });
    expect(isFenced(state)).toBe(false);
  });

  it('should give 將 another shot when it pushed somebody off and is still there', () => {
    const state = position({ [GENERAL]: [0, 0], 5: [800, 0], 6: [0, -800], 10: [-500, 0] });
    const next = engine.apply(state, 0, shoot(GENERAL, 200, 0));
    expect(next.spots[5]).toBeNull();
    expect(next.turn).toBe(0);
    const missed = engine.apply(state, 0, shoot(GENERAL, 0, 40));
    expect(missed.turn).toBe(1);
    const rider = position({ [RIDER]: [0, 0], 5: [800, 0], 6: [0, -800], 10: [-500, 0] });
    expect(engine.apply(rider, 0, shoot(RIDER, 200, 0)).turn).toBe(1);
  });

  it('should skip whoever is out, and count the round all the same', () => {
    const state = position({ 5: [0, 0], 10: [0, 700] }, { turn: 1, first: 0 });
    expect(engine.isOut(state, 0)).toBe(true);
    const next = engine.apply(state, 1, shoot(5, 40, 0));
    expect([next.turn, next.round]).toEqual([2, 2]);
    const after = engine.apply(next, 2, shoot(10, 40, 0));
    expect([after.turn, after.round]).toEqual([1, 3]);
  });

  it('should let the sand crumble, with whoever stands at the edge', () => {
    expect([radiusIn(1), radiusIn(8)]).toEqual([ARENA, ARENA]);
    expect(radiusIn(9)).toBeLessThan(ARENA);
    expect(radiusIn(99)).toBe(400);
    const state = position(
      { [GENERAL]: [0, 0], 5: [0, 980], 6: [300, 0], 10: [-400, 0] },
      { turn: 2, round: 8 }
    );
    const next = engine.apply(state, 2, shoot(10, -20, 0));
    expect(next.radius).toBe(radiusIn(9));
    expect([next.spots[5], next.spots[6]]).toEqual([null, [300, 0]]);
  });

  it.each([
    ['somebody else’s', shoot(5, 100, 0)],
    ['one that is gone', shoot(SOLDIER, 100, 0)],
    ['a pull that is too short', shoot(GENERAL, 5, 5)],
    ['a pull that is too long', shoot(GENERAL, 200, 200)],
    ['half numbers', shoot(GENERAL, 100.5, 0)],
    ['something more', { ...shoot(GENERAL, 100, 0), more: 1 }],
  ])('should refuse %s', (_, action) => {
    const state = position({ [GENERAL]: [0, 0], 5: [0, 500] });
    expect(() => engine.apply(state, 0, action)).toThrow();
  });
});

describe('The end', () => {
  const end = (places: Record<number, Spot>, round = 2) =>
    engine.result(position(places, { round }));

  it('should be when one side is left', () => {
    expect(end({ [GENERAL]: [0, 0], 5: [0, 500] })).toBeNull();
    expect(end({ 7: [0, 0] })).toMatchObject({ winner: 1 });
    expect(end({})).toMatchObject({ winner: null });
    const over = position({ 7: [0, 0] }, { turn: 1 });
    expect([engine.playersToAct(over), engine.legalActions(over, 1)]).toEqual([[], []]);
    expect(engine.isAllowed!(over, 1, shoot(7, 100, 0))).toBe(false);
  });

  it('should count the pieces when it takes too long', () => {
    const late = LAST_ROUND + 1;
    expect(end({ 0: [0, 0], 5: [0, 200], 6: [0, -200] }, late)).toMatchObject({ winner: 1 });
    expect(end({ 0: [0, 0], 5: [0, 200] }, late)).toMatchObject({ winner: null });
  });

  it('should be open to undo', () => {
    expect(engine.revealed(position({}), shoot(0, 100, 0))).toBe(false);
  });
});
