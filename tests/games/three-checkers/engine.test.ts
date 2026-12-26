import {
  Move,
  State,
  countInGoal,
  countSteps,
  engine,
  findPathOf,
  findStops,
} from '../../../src/games/three-checkers/engine';
import { PlayerCount, SIZES, getStar } from '../../../src/games/three-checkers/star';

const STANDARD = getStar('standard');
const { holes: HOLES, neighbours: NEIGHBOURS, sides: SIDES, distance } = STANDARD;
const begin = (count: number, random = () => 0) => engine.start(count, random, 'standard');

/** Hole at a row (0 at the top) and a place in it, from the left */
const at = (row: number, place: number) => HOLES.filter(hole => hole.y === row - 8)[place].index;

function position(
  playerCount: PlayerCount,
  pieces: Record<number, number>,
  changes: Partial<State> = {}
): State {
  return {
    playerCount,
    size: 'standard',
    pieces: HOLES.map(({ index }) => pieces[index] ?? null),
    turn: 0,
    movesLeft: 50,
    ...changes,
  };
}
const put = (holes: readonly number[], player: number) =>
  Object.fromEntries(holes.map(hole => [hole, player]));
const sorted = (holes: number[]) => [...holes].sort((a, b) => a - b);

describe('the star', () => {
  it('should have 121 holes, ten of them in each corner', () => {
    expect(HOLES).toHaveLength(121);
    const corners = ['bottom', 'bottom-left', 'top-left', 'top', 'top-right', 'bottom-right'];
    corners.forEach(corner => expect(HOLES.filter(h => h.corner === corner)).toHaveLength(10));
  });

  it('should be the same size in every direction', () => {
    const rows = Array.from({ length: 17 }, (_, i) => HOLES.filter(h => h.y === i - 8).length);
    expect(rows).toEqual([1, 2, 3, 4, 13, 12, 11, 10, 9, 10, 11, 12, 13, 4, 3, 2, 1]);
  });

  it('should have neighbours that agree with each other', () => {
    HOLES.forEach(({ index }) =>
      NEIGHBOURS[index].forEach((next, direction) => {
        if (next === null) return;
        expect(distance(index, next)).toBe(1);
        expect(NEIGHBOURS[next][(direction + 3) % 6]).toBe(index);
      })
    );
  });

  it('should give three players corners and goals that nobody shares', () => {
    const corners = SIDES[3].flatMap(({ home, goal }) => [home, goal]);
    expect(new Set(corners).size).toBe(6);
  });

  it('should send two players to where the other one starts', () => {
    expect(SIDES[2][0].goal).toBe(SIDES[2][1].home);
    expect(SIDES[2][1].goal).toBe(SIDES[2][0].home);
  });

  it('should have a goal tip with the whole goal around it', () => {
    SIDES[3].forEach(({ goalTip, goalHoles }) => {
      const near = HOLES.filter(({ index }) => distance(index, goalTip) <= 3);
      expect(near.map(h => h.index)).toEqual(goalHoles);
    });
  });
});

describe('starting', () => {
  it.each<PlayerCount>([2, 3])('should fill the homes of %i players', count => {
    const state = begin(count);
    SIDES[count].forEach(({ homeHoles }, player) =>
      homeHoles.forEach(hole => expect(state.pieces[hole]).toBe(player))
    );
    expect(state.pieces.filter(p => p !== null)).toHaveLength(count * 10);
    expect(state.movesLeft).toBe(STANDARD.movesPerPlayer * count);
  });

  it('should let chance decide who goes first', () => {
    expect([0, 0.4, 0.99].map(n => begin(3, () => n).turn)).toEqual([0, 1, 2]);
  });

  it('should have the fourteen usual first moves', () => {
    const state = begin(3);
    expect(engine.legalActions(state, 0)).toHaveLength(14);
    expect(engine.legalActions(state, 1)).toEqual([]);
  });
});

describe('moving', () => {
  const middle = at(8, 4);

  it('should step to all six neighbours', () => {
    const state = position(3, { [middle]: 0 });
    expect(sorted(findStops(state, middle))).toEqual(sorted(NEIGHBOURS[middle] as number[]));
  });

  it('should jump over a piece of anyone into the hole right behind it', () => {
    [0, 1, 2].forEach(owner => {
      const state = position(3, { [middle]: 0, [at(8, 5)]: owner });
      expect(findStops(state, middle)).toContain(at(8, 6));
      expect(findStops(state, middle)).not.toContain(at(8, 5));
    });
  });

  it('should not jump over two in a row, or over a gap', () => {
    const twoInRow = position(3, { [middle]: 0, [at(8, 5)]: 1, [at(8, 6)]: 1 });
    expect(findStops(twoInRow, middle)).not.toContain(at(8, 7));
    const gap = position(3, { [middle]: 0, [at(8, 6)]: 1 });
    expect(findStops(gap, middle)).not.toContain(at(8, 7));
    expect(findStops(gap, middle)).not.toContain(at(8, 8));
  });

  it('should jump on and on, and stop anywhere on the way', () => {
    const state = position(3, { [at(8, 0)]: 0, [at(8, 1)]: 1, [at(8, 3)]: 2, [at(8, 5)]: 0 });
    const stops = findStops(state, at(8, 0));
    expect(stops).toEqual(expect.arrayContaining([at(8, 2), at(8, 4), at(8, 6)]));
  });

  it('should not step after a jump', () => {
    const state = position(3, { [at(8, 0)]: 0, [at(8, 1)]: 1 });
    expect(findStops(state, at(8, 0))).not.toContain(at(8, 3));
  });

  it('should not jump over the hole it came from, or end where it began', () => {
    // A ring of pieces around a hole leads back to the start
    const around = NEIGHBOURS[at(8, 5)] as number[];
    const state = position(3, { ...put(around, 1), [middle]: 0 });
    expect(findStops(state, middle)).not.toContain(middle);
  });

  it('should not move an empty hole', () => {
    expect(findStops(position(3, {}), middle)).toEqual([]);
  });

  it('should tell the way a move went', () => {
    const before = position(3, { [at(8, 0)]: 0, [at(8, 1)]: 1, [at(8, 3)]: 2 });
    const jumps = { from: at(8, 0), to: at(8, 4) };
    expect(findPathOf(engine.apply(before, 0, jumps), jumps)).toEqual([
      at(8, 0),
      at(8, 2),
      at(8, 4),
    ]);
    const step = { from: at(8, 0), to: at(7, 1) };
    expect(findPathOf(engine.apply(before, 0, step), step)).toEqual([step.from, step.to]);
  });

  it('should cross corners of others, but not stop in them', () => {
    // Player 0 goes from bottom to top; the right corners belong to others
    const { goalHoles } = SIDES[3][1]; // Bottom right
    const edge = HOLES.find(
      ({ index, corner }) => corner === null && NEIGHBOURS[index].some(n => goalHoles.includes(n!))
    )!.index;
    const stops = findStops(position(3, { [edge]: 0 }), edge);
    expect(stops.length).toBeGreaterThan(0);
    stops.forEach(hole => expect(goalHoles).not.toContain(hole));
    expect(findStops(position(3, { [edge]: 1 }), edge).some(h => goalHoles.includes(h))).toBe(true);
  });

  it('should pass through a corner of others on the way to a hole outside it', () => {
    // Along row 12 lies the edge of the bottom-right corner: in at one hole, out at another
    const start = at(10, 7);
    const state = position(3, { [start]: 0, [at(11, 8)]: 1, [at(12, 8)]: 1 });
    const inside = at(12, 9);
    expect(HOLES[inside].corner).toBe('bottom-right');
    const stops = findStops(state, start);
    expect(stops).not.toContain(inside);
    expect(stops).toContain(at(12, 7));
  });

  it('should keep a piece in its goal, where it may still move', () => {
    const { goalHoles, goalTip } = SIDES[3][0];
    const front = at(3, 1);
    const stops = findStops(position(3, { [front]: 0 }), front);
    expect(stops.length).toBeGreaterThan(0);
    stops.forEach(hole => expect(goalHoles).toContain(hole));
    expect(stops).not.toContain(goalTip);
  });

  it('should let a piece go back into its home', () => {
    const stops = findStops(position(3, { [at(12, 5)]: 0 }), at(12, 5));
    expect(stops.some(hole => SIDES[3][0].homeHoles.includes(hole))).toBe(true);
  });
});

describe('playing', () => {
  it('should leave the old state alone and pass the turn', () => {
    const before = begin(3);
    const copy = JSON.stringify(before);
    const move = engine.legalActions(before, 0)[0];
    const after = engine.apply(before, 0, move);
    expect(JSON.stringify(before)).toBe(copy);
    expect(after.pieces[move.from]).toBeNull();
    expect(after.pieces[move.to]).toBe(0);
    expect(after.turn).toBe(1);
    expect(after.movesLeft).toBe(before.movesLeft - 1);
  });

  it('should refuse what the rules do not allow', () => {
    const state = begin(3);
    const move = engine.legalActions(state, 0)[0];
    const illegal: [number, Move, string][] = [
      [1, move, 'turn'],
      [0, { ...move, from: SIDES[3][1].homeHoles[0] }, 'Not a piece'],
      [0, { ...move, to: at(8, 4) }, 'cannot get there'],
      [0, { ...move, to: 500 }, 'cannot get there'],
      [0, { from: -1, to: 0 }, 'Not a piece'],
    ];
    illegal.forEach(([player, action, error]) =>
      expect(() => engine.apply(state, player, action)).toThrow(error)
    );
  });

  it('should hide nothing and knock nobody out', () => {
    const state = begin(3);
    expect(engine.viewFor(state, 1)).toBe(state);
    expect(engine.revealed(state, engine.legalActions(state, 0)[0])).toBe(false);
    expect(engine.isOut(state, 2)).toBe(false);
  });

  it('should pass over a player who cannot move', () => {
    // Player 1 has one piece, in the point of its goal behind five others
    const { goalTip } = SIDES[3][1];
    const behind = HOLES.filter(h => [1, 2].includes(distance(h.index, goalTip)));
    const state = position(3, {
      ...put(
        behind.map(h => h.index),
        2
      ),
      [goalTip]: 1,
      [at(8, 0)]: 2,
      [at(8, 4)]: 0,
    });
    expect(engine.apply(state, 0, { from: at(8, 4), to: at(8, 5) }).turn).toBe(2);
  });

  it('should count when nobody can move any more', () => {
    // A full board but for one hole, and nobody home
    const full = position(3, {}, { turn: 1 });
    full.pieces = HOLES.map(() => 1);
    SIDES[3][1].goalHoles.forEach(hole => (full.pieces[hole] = 0));
    // Player 1 fills it, and leaves one in a corner where nobody else may stop
    const outside = (hole: number | null) => hole !== null && HOLES[hole].corner === null;
    const from = SIDES[3][2].homeHoles.find(hole => NEIGHBOURS[hole].some(outside))!;
    const to = NEIGHBOURS[from].find(outside)!;
    full.pieces[to] = null;
    const after = engine.apply(full, 1, { from, to });
    expect(after.movesLeft).toBe(0);
    expect(engine.playersToAct(after)).toEqual([]);
  });
});

describe('ending', () => {
  const [first, second] = SIDES[3];

  it('should be won by whoever has all pieces home first', () => {
    const front = at(3, 0);
    const outside = NEIGHBOURS[front].find(n => n !== null && HOLES[n].corner === null)!;
    const goal = first.goalHoles.filter(hole => hole !== front);
    const state = position(3, { ...put(goal, 0), [outside]: 0, ...put(second.homeHoles, 1) });
    expect(engine.result(state)).toBeNull();
    const after = engine.apply(state, 0, { from: outside, to: front });
    expect(engine.result(after)).toEqual({ winner: 0, reason: '全部到家' });
    expect(engine.playersToAct(after)).toEqual([]);
    expect(engine.legalActions(after, after.turn)).toEqual([]);
    expect(() => engine.apply(after, after.turn, { from: 0, to: 1 })).toThrow('ended');
  });

  it('should not count a corner as home before it is full', () => {
    const state = position(3, put(first.goalHoles.slice(1), 0));
    expect(engine.result(state)).toBeNull();
  });

  describe('against somebody who never leaves, with two players', () => {
    const { goalHoles } = SIDES[2][0];
    const filled = (own: number) =>
      position(2, {
        ...put(goalHoles.slice(0, 10 - own), 1),
        ...put(goalHoles.slice(10 - own), 0),
      });

    it('should be home with more than half of a full corner', () => {
      expect(engine.result(filled(6))?.winner).toBe(0);
      expect(engine.result(filled(9))?.winner).toBe(0);
    });

    it('should not be home with fewer, so a few early arrivals win nothing', () => {
      expect(engine.result(filled(5))).toBeNull();
      expect(engine.result(begin(2))).toBeNull();
    });
  });

  describe('when the moves run out', () => {
    const over = { movesLeft: 0 };
    const reason = '步數到了，比誰走得遠';

    it('should be won by the most pieces home', () => {
      const pieces = { ...put(first.goalHoles.slice(0, 2), 0), [second.goalHoles[0]]: 1 };
      expect(engine.result(position(3, pieces, over))).toEqual({ winner: 0, reason });
    });

    it('should then be won by the fewest steps to go', () => {
      const near = { [at(4, 4)]: 0, [second.homeHoles[0]]: 1, [SIDES[3][2].homeHoles[0]]: 2 };
      const state = position(3, near, over);
      expect(countInGoal(state, 0)).toBe(0);
      expect(countSteps(state, 0)).toBeLessThan(countSteps(state, 1));
      expect(engine.result(state)?.winner).toBe(0);
    });

    it('should be a draw when the best are level', () => {
      const start = begin(3);
      expect(engine.result({ ...start, movesLeft: 0 })).toEqual({ winner: null, reason });
    });

    it('should end with the last move', () => {
      const state = { ...begin(3), movesLeft: 1 };
      const after = engine.apply(state, 0, engine.legalActions(state, 0)[0]);
      expect(engine.result(after)?.reason).toBe(reason);
    });
  });
});

describe('the four boards', () => {
  it.each([
    ['small', 73, 10],
    ['six', 73, 6],
    ['standard', 121, 10],
    ['large', 181, 10],
  ] as const)('should make the %s one of %i holes with %i pieces each', (size, holes, pieces) => {
    const star = getStar(size);
    expect(star.holes).toHaveLength(holes);
    expect(star.piecesPerPlayer).toBe(pieces);
    ([2, 3] as const).forEach(count => {
      const state = engine.start(count, () => 0, size);
      expect(state.size).toBe(size);
      star.sides[count].forEach(({ homeHoles, goalHoles, goalTip }, player) => {
        expect(homeHoles).toHaveLength(pieces);
        expect(goalHoles).toHaveLength(pieces);
        expect(goalHoles).toContain(goalTip);
        expect(state.pieces.filter(owner => owner === player)).toHaveLength(pieces);
        expect(countInGoal(state, player)).toBe(0);
      });
    });
  });

  it('should list every size, the usual one first', () => {
    expect(SIZES[0]).toBe(engine.start(3, () => 0).size);
    expect(engine.start(3, () => 0, 'unknown').size).toBe(SIZES[0]);
    expect(getStar('large')).toBe(getStar('large'));
  });

  describe('on the small one, where homes and goals of neighbours share a hole', () => {
    const { holes, sides, neighbours } = getStar('small');
    const [first, second] = sides[3];
    const shared = first.goalHoles.filter(hole => second.homeHoles.includes(hole));
    const alone = (hole: number, player: number): State => ({
      playerCount: 3,
      size: 'small',
      pieces: holes.map(({ index }) => (index === hole ? player : null)),
      turn: player,
      movesLeft: 50,
    });

    it('should share exactly one', () => {
      expect(shared).toHaveLength(1);
      expect(holes[shared[0]].corner).toBeNull();
    });

    it('should let nobody stop in the goal of somebody else, but for their own home', () => {
      holes.forEach(({ index, corner }) => {
        if (corner !== null) return;
        findStops(alone(index, 2), index).forEach(stop => {
          const isFirstGoal = first.goalHoles.includes(stop);
          expect(isFirstGoal && !sides[3][2].homeHoles.includes(stop)).toBe(false);
        });
      });
      const beside = neighbours[shared[0]].find(n => n !== null && holes[n].corner === null)!;
      expect(findStops(alone(beside, 1), beside)).toContain(shared[0]);
    });

    it('should be won although a neighbour never leaves the shared hole', () => {
      const pieces: State['pieces'] = holes.map(() => null);
      first.goalHoles.forEach(hole => (pieces[hole] = 0));
      const state = { ...alone(0, 0), pieces };
      pieces[shared[0]] = 1;
      expect(engine.result(state)).toEqual({ winner: 0, reason: '全部到家' });
      pieces[shared[0]] = null;
      expect(engine.result(state)).toBeNull();
    });
  });

  it('should let pieces rest in the free row before their own corner on the large one', () => {
    const { holes, sides } = getStar('large');
    const row = holes.filter(({ y }) => y === 6 || y === -6);
    row.forEach(({ index, corner }) => {
      if (corner !== 'bottom' && corner !== 'top') return;
      expect(sides[3][0].isOpen[index]).toBe(true);
      expect(sides[3][1].isOpen[index]).toBe(false);
    });
  });
});
