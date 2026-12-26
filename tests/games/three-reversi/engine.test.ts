import { EMPTY, ReversiState, countStones, engine } from '../../../src/games/three-reversi/engine';

const NAMES = 'ABC';
const start = (playerCount: number) => engine.start(playerCount, () => 0);

/** Rows top to bottom; A, B and C are the players in order, a point is an empty cell */
function position(rows: string[], turn: number, playerCount = 3): ReversiState {
  const size = playerCount === 2 ? 8 : 9;
  const text = rows
    .map(row => row.padEnd(size, '.'))
    .join('')
    .padEnd(size * size, '.');
  return { playerCount, stones: [...text].map(c => NAMES.indexOf(c)), turn, last: null };
}

function draw({ stones, playerCount }: ReversiState): string[] {
  const size = playerCount === 2 ? 8 : 9;
  return Array.from({ length: size }, (_, y) =>
    stones
      .slice(y * size, y * size + size)
      .map(s => NAMES[s] ?? '.')
      .join('')
  );
}

const cells = (state: ReversiState, player: number) =>
  engine.legalActions(state, player).map(a => a.cell);

describe('three-colour Reversi rules', () => {
  describe('start', () => {
    it('should give each of three players three stones, one in every row and column', () => {
      expect(draw(start(3)).slice(3, 6)).toEqual(['...ABC...', '...BCA...', '...CAB...']);
      expect(countStones(start(3))).toEqual([3, 3, 3]);
      expect(engine.playersToAct(start(3))).toEqual([0]);
    });

    it('should be the usual game for two', () => {
      expect(draw(start(2)).slice(3, 5)).toEqual(['...BA...', '...AB...']);
      expect(cells(start(2), 0)).toEqual([19, 26, 37, 44]);
    });
  });

  describe('placing', () => {
    it('should turn a row of both rivals as a whole', () => {
      const next = engine.apply(position(['ABCB.'], 0), 0, { cell: 4 });
      expect(draw(next)[0]).toBe('AAAAA....');
      expect(next.last).toMatchObject({ player: 0, cell: 4 });
      expect([...next.last!.flipped].sort()).toEqual([1, 2, 3]);
    });

    it('should turn every trapped row at once, also slanting ones', () => {
      const state = position(
        ['A..A..A', '.B.C.B.', '..CBC..', 'ABC.BCA', '..BCB..', '.C.B.C.', 'A..A..A'],
        0
      );
      const next = engine.apply(state, 0, { cell: 3 * 9 + 3 });
      expect(draw(next).slice(0, 7)).toEqual([
        'A..A..A..',
        '.A.A.A...',
        '..AAA....',
        'AAAAAAA..',
        '..AAA....',
        '.A.A.A...',
        'A..A..A..',
      ]);
    });

    it('should leave rows alone that end in a gap, at the edge, or next to an own stone', () => {
      const gapThenEdge = ['A.BB.', '', '', '......ABB', '', '', 'AA.'];
      expect(cells(position(gapThenEdge, 0), 0)).toEqual([]);
      // The row to the left is closed by A, the one to the right by nobody, the one below by A
      const mixed = engine.apply(position(['AB.BC', '..C', '..A'], 0), 0, { cell: 2 });
      expect(draw(mixed)[0]).toBe('AAABC....');
      expect(draw(mixed)[1]).toBe('..A......');
    });

    it('should not change the state it was given', () => {
      const state = start(3);
      const before = JSON.stringify(state);
      engine.apply(state, 0, engine.legalActions(state, 0)[0]);
      expect(JSON.stringify(state)).toBe(before);
    });

    it.each([
      ['a taken cell', 0, 40],
      ['a cell that traps nothing', 0, 0],
      ['a cell off the board', 0, 99],
      ['someone whose turn it is not', 1, 30],
    ])('should refuse %s', (_, player, cell) => {
      expect(() => engine.apply(start(3), player, { cell })).toThrow();
    });

    it('should offer nothing to someone whose turn it is not', () => {
      expect(cells(start(3), 1)).toEqual([]);
    });
  });

  describe('turns', () => {
    it('should pass from player to player', () => {
      let state = start(3);
      for (const player of [0, 1, 2, 0]) {
        expect(engine.playersToAct(state)).toEqual([player]);
        state = engine.apply(state, player, engine.legalActions(state, player)[0]);
        expect(state.last!.skipped).toEqual([]);
      }
    });

    it('should pass over a player with nowhere to go, and say so', () => {
      // After A takes the first row, B has a stone but traps nothing, while C still can
      const state = position(['AB', '', '', '', 'CA', '', 'B'], 0);
      const next = engine.apply(state, 0, { cell: 2 });
      expect(next.last!.skipped).toEqual([1]);
      expect(next.turn).toBe(2);
    });

    it('should let somebody go again when nobody else can', () => {
      const state = position(['AB', '', '', 'AB', '', 'C'], 0, 3);
      const next = engine.apply(state, 0, { cell: 2 });
      // B is not wiped out and has nowhere to go, nor has C
      expect(next.last!.skipped).toEqual([1, 2]);
      expect(next.turn).toBe(0);
    });

    it('should let a player without stones come back beside any stone', () => {
      const next = engine.apply(position(['AB', '', '', 'CA'], 0), 0, { cell: 2 });
      expect(countStones(next)[1]).toBe(0);
      expect(next.turn).toBe(1);
      expect(engine.isOut(next, 1)).toBe(false);
      const open = cells(next, 1);
      expect(open).toEqual([3, 9, 10, 11, 12, 18, 19, 20, 29, 36, 37, 38]);
      const back = engine.apply(next, 1, { cell: 3 });
      expect(draw(back)[0]).toBe('AAAB.....');
      expect(back.last!.flipped).toEqual([]);
    });
  });

  describe('end', () => {
    const full = (row: string) => new Array(9).fill(row);

    it('should end when the board is full, and count', () => {
      const rows = full('AAAABBBCC');
      rows[0] = '.BAABBBCC';
      const state = engine.apply(position(rows, 0), 0, { cell: 0 });
      expect(engine.playersToAct(state)).toEqual([]);
      expect(state.last!.skipped).toEqual([]);
      expect(engine.legalActions(state, 0)).toEqual([]);
      expect(engine.result(state)).toEqual({ winner: 0, reason: '最多子，36：27：18' });
    });

    it('should end early when nobody can go on', () => {
      const state = engine.apply(position(['BA.', '', '', 'A.C', '', '', 'B'], 1), 1, { cell: 2 });
      // Each colour has stones, and no row is trapped anywhere
      expect(state.turn).toBeNull();
      expect(engine.result(state)).toEqual({ winner: 1, reason: '最多子，4：1：1' });
    });

    it('should be a draw when two are level at the top', () => {
      const rows = full('AAAABBBBC');
      rows[0] = '.BAABBBBC';
      const state = engine.apply(position(rows, 0), 0, { cell: 0 });
      expect(engine.result(state)).toEqual({ winner: null, reason: '一樣多，36：36：9' });
    });

    it('should have no result before that', () => {
      expect(engine.result(start(3))).toBeNull();
    });
  });

  it('should hide nothing', () => {
    const state = start(3);
    expect(engine.viewFor(state, 1)).toBe(state);
    expect(engine.revealed(state, { cell: 30 })).toBe(false);
    expect(state.stones).toContain(EMPTY);
  });
});
