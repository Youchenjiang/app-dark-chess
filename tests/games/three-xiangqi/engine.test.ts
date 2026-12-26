/**
 * Rules of Chinese chess for two and three sides
 */

import {
  CANNON,
  CHARIOT,
  ELEPHANT,
  EMPTY,
  GENERAL,
  GUARD,
  HORSE,
  QUIET_LIMIT,
  SOLDIER,
  XiangqiState,
  attackersOf,
  engine,
  fingerprint,
  kindOf,
  ownerOf,
  reachOf,
  toCell,
} from '../../../src/games/three-xiangqi/engine';
import { getGeometry, toIndex, toPoint } from '../../../src/games/three-xiangqi/geometry';

const at = toIndex;
/** Owner, kind, side it stands on, row, file, and the side it set out from if that is another */
type Placed = [number, number, number, number, number, number?];

function position(sides: number, pieces: Placed[], changes: Partial<XiangqiState> = {}) {
  const board = new Array<number>(sides * 45).fill(EMPTY);
  pieces.forEach(([owner, kind, side, row, file, home = owner]) => {
    board[at(side, row, file)] = toCell(owner, home, kind);
  });
  const state = { ...engine.start(sides, Math.random), board, ...changes };
  return { ...state, seen: changes.seen ?? [fingerprint(board, state.turn)] };
}

/** Generals off the middle files, so that they do not look at each other */
const GENERALS: Placed[] = [
  [0, GENERAL, 0, 0, 4],
  [1, GENERAL, 1, 1, 4],
  [2, GENERAL, 2, 0, 4],
  [0, SOLDIER, 0, 3, 4],
  [1, SOLDIER, 1, 3, 4],
  [2, SOLDIER, 2, 3, 4],
];

function reach(sides: number, piece: Placed, others: Placed[] = []): string[] {
  const { board } = position(sides, [piece, ...others]);
  const [, , side, row, file] = piece;
  return reachOf(getGeometry(sides), board, at(side, row, file))
    .map(index => {
      const point = toPoint(index);
      return [point.side, point.row, point.file].join('');
    })
    .sort();
}

function countGames(state: XiangqiState, depth: number): number {
  const actions = engine.legalActions(state, state.turn);
  if (depth === 1) return actions.length;
  return actions.reduce(
    (sum, action) => sum + countGames(engine.apply(state, state.turn, action), depth - 1),
    0
  );
}

describe('two sides', () => {
  it('should allow as many games as ordinary Chinese chess', () => {
    // Known numbers for the first one, two and three turns
    const start = engine.start(2, Math.random);
    expect(countGames(start, 1)).toBe(44);
    expect(countGames(start, 2)).toBe(1920);
    expect(countGames(start, 3)).toBe(79666);
  });
});

describe('start', () => {
  it('should give everybody sixteen pieces and the first turn to player one', () => {
    const state = engine.start(3, Math.random);
    [0, 1, 2].forEach(side =>
      expect(state.board.filter(cell => cell !== EMPTY && ownerOf(cell) === side)).toHaveLength(16)
    );
    expect(engine.playersToAct(state)).toEqual([0]);
    expect(engine.legalActions(state, 1)).toEqual([]);
    expect(engine.legalActions(state, 0)).toHaveLength(44);
  });
});

describe('where three sides meet', () => {
  it('should join each half of a side to the neighbour on that side', () => {
    // From the river, straight across
    expect(reach(3, [0, SOLDIER, 0, 4, 0])).toEqual(['248']);
    expect(reach(3, [0, SOLDIER, 0, 4, 3])).toEqual(['245']);
    expect(reach(3, [0, SOLDIER, 0, 4, 5])).toEqual(['143']);
    expect(reach(3, [0, SOLDIER, 0, 4, 8])).toEqual(['140']);
    expect(reach(3, [1, SOLDIER, 1, 4, 3])).toEqual(['045']);
    expect(reach(3, [2, SOLDIER, 2, 4, 8])).toEqual(['040']);
  });

  it('should lead the middle file into both', () => {
    expect(reach(3, [0, SOLDIER, 0, 4, 4])).toEqual(['144', '244']);
    const chariot = reach(3, [0, CHARIOT, 0, 3, 4]);
    [1, 2].forEach(side =>
      [0, 1, 2, 3, 4].forEach(row => expect(chariot).toContain(`${side}${row}4`))
    );
    expect(new Set(chariot).size).toBe(chariot.length);
  });

  it('should stop a chariot in one branch only', () => {
    const chariot = reach(3, [0, CHARIOT, 0, 3, 4], [[1, SOLDIER, 1, 4, 4]]);
    expect(chariot).toContain('144');
    expect(chariot).not.toContain('134');
    expect(chariot).toContain('204');
  });

  it('should let a cannon jump at the centre', () => {
    const cannon = reach(
      3,
      [0, CANNON, 0, 3, 4],
      [
        [0, SOLDIER, 0, 4, 4],
        [1, SOLDIER, 1, 2, 4],
        [2, SOLDIER, 2, 3, 4],
      ]
    );
    expect(cannon).toContain('124');
    expect(cannon).toContain('234');
    expect(cannon).not.toContain('144');
    // Once in front of the screen, and never behind the first piece it could take
    expect(cannon.filter(point => point[0] === '1')).toEqual(['124']);
  });

  it('should take the horse one step along a line and one across a square', () => {
    expect(reach(3, [0, HORSE, 0, 3, 4])).toEqual(
      ['013', '015', '022', '026', '042', '046', '143', '245'].sort()
    );
    // From the centre, over the river
    const fromCentre = reach(3, [0, HORSE, 0, 4, 4]);
    expect(fromCentre).toEqual(
      ['023', '025', '032', '036', '142', '246', '133', '135', '233', '235'].sort()
    );
    // Beside the centre
    expect(reach(3, [0, HORSE, 0, 4, 3])).toEqual(
      ['022', '024', '031', '035', '143', '234', '236', '247'].sort()
    );
    // At the edge
    expect(reach(3, [0, HORSE, 0, 4, 0])).toEqual(['021', '032', '237', '246'].sort());
    expect(reach(3, [0, HORSE, 0, 3, 8])).toEqual(['017', '026', '046', '141'].sort());
  });

  it('should stop the horse at its leg', () => {
    const free = reach(3, [0, HORSE, 0, 4, 4]);
    const stopped = reach(3, [0, HORSE, 0, 4, 4], [[0, SOLDIER, 1, 4, 4]]);
    expect(free.filter(point => !stopped.includes(point))).toEqual(['133', '135']);
  });
});

describe('pieces near home', () => {
  it('should keep the elephant on its side and stop it at its eye', () => {
    expect(reach(3, [0, ELEPHANT, 0, 2, 4])).toEqual(['002', '006', '042', '046']);
    expect(reach(3, [0, ELEPHANT, 0, 2, 4], [[1, SOLDIER, 0, 3, 5]])).toEqual([
      '002',
      '006',
      '042',
    ]);
    expect(reach(3, [0, ELEPHANT, 0, 4, 2])).toEqual(['020', '024']);
  });

  it('should keep guards and generals in the palace', () => {
    expect(reach(3, [0, GUARD, 0, 1, 4])).toEqual(['003', '005', '023', '025']);
    expect(reach(3, [0, GUARD, 0, 2, 3])).toEqual(['014']);
    expect(reach(3, [0, GENERAL, 0, 2, 3])).toEqual(['013', '024']);
  });

  it('should let soldiers go sideways across the river, and never back', () => {
    expect(reach(3, [0, SOLDIER, 0, 3, 2])).toEqual(['042']);
    expect(reach(3, [0, SOLDIER, 1, 4, 3])).toEqual(['133', '142', '144']);
    expect(reach(3, [0, SOLDIER, 1, 0, 0])).toEqual(['101']);
    expect(reach(3, [0, SOLDIER, 1, 2, 8])).toEqual(['118', '127']);
  });

  it('should keep the way forward of a soldier that changed sides', () => {
    // Set out from side 1, now played by 0: on side 1 it still goes to the river
    expect(reach(3, [0, SOLDIER, 1, 3, 2, 1])).toEqual(['142']);
    expect(reach(3, [0, SOLDIER, 0, 3, 2, 1])).toEqual(['022', '031', '033']);
  });
});

describe('check', () => {
  it('should find every kind of attacker', () => {
    const { board } = position(3, [
      [0, GENERAL, 0, 0, 4],
      [1, CHARIOT, 0, 0, 0],
      [0, SOLDIER, 0, 0, 6],
      [2, CANNON, 0, 0, 8],
      [1, HORSE, 0, 2, 3],
      [2, HORSE, 0, 2, 5],
      [0, GUARD, 0, 1, 5],
      [1, SOLDIER, 0, 1, 4],
      [1, GENERAL, 1, 0, 4],
    ]);
    const found = attackersOf(getGeometry(3), board, at(0, 0, 4), 0);
    expect(found.sort()).toEqual([at(0, 0, 0), at(0, 0, 8), at(0, 2, 3), at(0, 1, 4)].sort());
  });

  it('should not let generals look at each other along the middle file', () => {
    const state = position(3, [
      [0, GENERAL, 0, 0, 4],
      [0, CHARIOT, 0, 3, 4],
      [1, GENERAL, 1, 0, 4],
      [2, GENERAL, 2, 0, 3],
    ]);
    const chariot = engine.legalActions(state, 0).filter(({ from }) => from === at(0, 3, 4));
    // It may stay between the two, or give way only by going into the same branch
    expect(chariot.map(({ to }) => toPoint(to))).not.toContainEqual({ side: 0, row: 3, file: 3 });
    expect(chariot).toContainEqual({ from: at(0, 3, 4), to: at(1, 2, 4) });
    expect(chariot).not.toContainEqual({ from: at(0, 3, 4), to: at(2, 2, 4) });
  });

  it('should have a check answered, and never let a general be taken', () => {
    const state = position(3, [
      ...GENERALS,
      [1, CHARIOT, 0, 0, 0],
      [0, CHARIOT, 0, 4, 2],
      [2, CHARIOT, 0, 2, 0],
    ]);
    engine.legalActions(state, 0).forEach(action => {
      const after = engine.apply(state, 0, action);
      expect(
        attackersOf(getGeometry(3), after.board, after.board.indexOf(toCell(0, 0, 0)), 0)
      ).toEqual([]);
    });
    // The rival whose turn it is cannot take a general that has had no turn to get away
    const next = { ...state, turn: 1 };
    expect(engine.legalActions(next, 1)).not.toContainEqual({ from: at(0, 0, 0), to: at(0, 0, 4) });
  });
});

/** Side 1 has a bare general in the corner of its palace, and two chariots of side 0 near it */
const MATE_IN_ONE: Placed[] = [
  ...GENERALS.filter(([owner, kind]) => !(owner === 1 && kind === GENERAL)),
  [1, GENERAL, 1, 0, 3],
  [0, CHARIOT, 1, 1, 8],
  [0, CHARIOT, 0, 4, 8],
  [1, HORSE, 1, 4, 7],
];
const MATE = { from: at(0, 4, 8), to: at(1, 0, 0) };

describe('falling', () => {
  it('should hand the pieces of a mated side to whoever gave check', () => {
    const state = position(3, MATE_IN_ONE, { quiet: 7 });
    const after = engine.apply(state, 0, MATE);
    expect(after.fallen).toEqual([{ side: 1, heir: 0 }]);
    expect(after.out).toEqual([false, true, false]);
    expect(engine.isOut(after, 1)).toBe(true);
    expect(after.turn).toBe(2);
    expect(after.quiet).toBe(0);
    expect(after.result).toBeNull();
    expect(after.board[at(1, 0, 3)]).toBe(EMPTY);
    expect(after.board[at(1, 4, 7)]).toBe(toCell(0, 1, HORSE));
    expect(after.board[at(1, 3, 4)]).toBe(toCell(0, 1, SOLDIER));

    // The side that is out is skipped from then on
    const [action] = engine.legalActions(after, 2);
    const next = engine.apply(after, 2, action);
    expect(next.turn).toBe(0);
    expect(next.fallen).toEqual([]);
    expect(engine.legalActions(next, 0).some(({ from }) => from === at(1, 4, 7))).toBe(true);
  });

  it('should give them to the next in turn when both rivals give check', () => {
    // Side 0 closes the net, but side 2 comes right after side 1
    const state = position(3, [...MATE_IN_ONE, [2, HORSE, 1, 2, 2]]);
    const after = engine.apply(state, 0, MATE);
    expect(after.fallen).toEqual([{ side: 1, heir: 2 }]);
  });

  it('should give them to the last to move when nobody gives check', () => {
    const state = position(3, [
      ...GENERALS.slice(0, 1),
      ...GENERALS.slice(2, 4),
      GENERALS[5],
      [1, GENERAL, 1, 0, 3],
      [0, CHARIOT, 1, 1, 8],
      [0, CHARIOT, 0, 2, 5],
      [0, CHARIOT, 1, 2, 4],
    ]);
    const after = engine.apply(state, 0, { from: at(1, 2, 4), to: at(1, 2, 5) });
    expect(after.fallen).toEqual([]); // 將 can still step to the middle
    const stuck = engine.apply(state, 0, { from: at(0, 2, 5), to: at(0, 2, 6) });
    expect(stuck.fallen).toEqual([{ side: 1, heir: 0 }]);
  });

  it('should end the game when one side is left', () => {
    const duel = position(
      3,
      MATE_IN_ONE.filter(([owner]) => owner !== 2),
      { out: [false, false, true] }
    );
    const mated = engine.apply(duel, 0, MATE);
    expect(engine.result(mated)).toEqual({ winner: 0, reason: '將死' });
    expect(engine.playersToAct(mated)).toEqual([]);
    expect(engine.legalActions(mated, 0)).toEqual([]);

    const stuck = position(2, [
      [0, GENERAL, 0, 0, 4],
      [1, GENERAL, 1, 0, 3],
      [0, CHARIOT, 1, 1, 8],
      [0, CHARIOT, 1, 2, 5],
    ]);
    const after = engine.apply(stuck, 0, { from: at(1, 2, 5), to: at(1, 2, 4) });
    expect(engine.result(after)).toEqual({ winner: 0, reason: '對手無路可走' });
  });
});

describe('endless games', () => {
  const quietState = (changes: Partial<XiangqiState> = {}) =>
    position(
      2,
      [
        [0, GENERAL, 0, 0, 4],
        [1, GENERAL, 1, 0, 4],
        [0, SOLDIER, 0, 3, 4],
        [0, CHARIOT, 0, 0, 0],
        [1, CHARIOT, 1, 0, 0],
        [1, SOLDIER, 1, 3, 0],
      ],
      changes
    );
  const play = (state: XiangqiState, moves: [number, number][]) =>
    moves.reduce((s, [from, to]) => engine.apply(s, s.turn, { from, to }), state);

  it('should be a draw after many turns without a capture', () => {
    const state = quietState({ quiet: QUIET_LIMIT - 1 });
    const after = engine.apply(state, 0, { from: at(0, 0, 0), to: at(0, 1, 0) });
    expect(engine.result(after)).toEqual({ winner: null, reason: '太久沒吃子' });
    // A capture starts the count again
    const taking = quietState({ quiet: QUIET_LIMIT - 1, turn: 0 });
    taking.board[at(0, 2, 0)] = toCell(1, 1, SOLDIER);
    const taken = engine.apply(taking, 0, { from: at(0, 0, 0), to: at(0, 2, 0) });
    expect(taken.quiet).toBe(0);
    expect(taken.seen).toHaveLength(1);
    expect(taken.result).toBeNull();
  });

  it('should be a draw when a position comes up for the third time', () => {
    const round: [number, number][] = [
      [at(0, 0, 0), at(0, 1, 0)],
      [at(1, 0, 0), at(1, 1, 0)],
      [at(0, 1, 0), at(0, 0, 0)],
      [at(1, 1, 0), at(1, 0, 0)],
    ];
    const once = play(quietState(), round);
    expect(once.result).toBeNull();
    const twice = play(once, round);
    expect(twice.result).toEqual({ winner: null, reason: '同樣的局面第三次' });
  });

  it('should not let checks go on for ever', () => {
    const chase = position(
      2,
      [
        [0, GENERAL, 0, 0, 5],
        [1, GENERAL, 1, 0, 4],
        [0, CHARIOT, 1, 0, 0],
        [1, CHARIOT, 0, 3, 0],
      ],
      { turn: 1 }
    );
    const round: [number, number][] = [
      [at(1, 0, 4), at(1, 1, 4)],
      [at(1, 0, 0), at(1, 1, 0)],
      [at(1, 1, 4), at(1, 0, 4)],
      [at(1, 1, 0), at(1, 0, 0)],
    ];
    const once = play(chase, round);
    const almost = play(once, round.slice(0, 3));
    const again = { from: at(1, 1, 0), to: at(1, 0, 0) };
    expect(engine.legalActions(almost, 0)).not.toContainEqual(again);
    expect(engine.legalActions(once, 1).length).toBeGreaterThan(0);

    expect(() => engine.apply(almost, 0, again)).toThrow('Not a legal move');
  });

  it('should allow it to a side that has nothing else to play', () => {
    const state = position(2, [
      [0, GENERAL, 0, 0, 3],
      [1, GENERAL, 1, 0, 4],
      [0, SOLDIER, 1, 0, 3],
      [0, GUARD, 1, 0, 2],
    ]);
    const only = { from: at(0, 0, 3), to: at(0, 1, 3) };
    expect(engine.legalActions(state, 0)).toEqual([only]);
    const board = [...state.board];
    board[only.to] = board[only.from];
    board[only.from] = EMPTY;
    const print = fingerprint(board, 1);
    expect(engine.legalActions({ ...state, seen: [print, print] }, 0)).toEqual([only]);
  });
});

describe('what the app asks for', () => {
  it('should refuse a move that is not legal, or out of turn', () => {
    const state = engine.start(3, Math.random);
    expect(() => engine.apply(state, 0, { from: 0, to: 44 })).toThrow('Not a legal move');
    expect(() => engine.apply(state, 1, { from: at(1, 3, 0), to: at(1, 4, 0) })).toThrow();
  });

  it('should hide nothing', () => {
    const state = engine.start(3, Math.random);
    expect(engine.viewFor(state, 1)).toBe(state);
    expect(engine.viewFor(state, null)).toBe(state);
    expect(engine.revealed(state, { from: 27, to: 36 })).toBe(false);
    expect(kindOf(state.board[4])).toBe(GENERAL);
  });
});
