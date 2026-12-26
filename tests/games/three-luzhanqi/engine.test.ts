import {
  ArmyAction,
  ArmyState,
  NOBODY,
  QUIET_LIMIT,
  engine,
  kindOf,
} from '../../../src/games/three-luzhanqi/engine';
import { mirror, swap } from '../../../src/games/three-luzhanqi/layouts';
import { ARMY_SIZE, CENTRE, nodeAt } from '../../../src/games/three-luzhanqi/map';
import { clash, isLayoutLegal } from '../../../src/games/three-luzhanqi/pieces';
import { createRandom } from '../checkGame';
import { placed, startedGame } from './helpers';

const move = (from: number, to: number): ArmyAction => ({ type: 'move', from, to });
/** Where the piece on `from` can go, in order */
const reach = (state: ArmyState, from: number, side = 0) =>
  engine
    .legalActions(state, side)
    .flatMap(action => (action.type === 'move' && action.from === from ? [action.to] : []))
    .sort((a, b) => a - b);
/** Keeps everybody in the game and able to move, far from everything else */
const REST = {
  '0:5,1': 'F',
  '0:3,2': '8',
  '1:5,1': 'F',
  '1:3,2': '8',
  '2:5,1': 'F',
  '2:3,2': '8',
};

describe('Who beats whom', () => {
  it.each([
    ['1', '2', 'attacker'],
    ['8', '9', 'attacker'],
    ['9', '1', 'defender'],
    ['5', '5', 'none'],
    ['9', 'M', 'attacker'],
    ['1', 'M', 'defender'],
    ['B', 'M', 'none'],
    ['B', '1', 'none'],
    ['1', 'B', 'none'],
    ['8', 'F', 'attacker'],
    ['B', 'F', 'none'],
  ])('%s against %s leaves the %s', (attacker, defender, left) => {
    expect(clash(attacker, defender)).toBe(left);
  });
});

describe('Setting up', () => {
  it('should offer every side its own legal setups, and ask all of them at once', () => {
    const state = engine.start(3, createRandom(3));
    expect(engine.playersToAct(state)).toEqual([0, 1, 2]);
    for (let seed = 1; seed <= 200; seed++) {
      const { offers } = engine.start(3, createRandom(seed));
      offers.flat().forEach(layout => {
        expect(isLayoutLegal(layout)).toBe(true);
        expect(isLayoutLegal(mirror(layout))).toBe(true);
      });
      expect(new Set(offers[0]).size).toBe(5);
    }
  });

  it('should accept any legal setup, in any order, and start with the first player', () => {
    let state = engine.start(3, createRandom(3));
    const own = mirror(state.offers[2][1]);
    state = engine.apply(state, 2, { type: 'setup', layout: own });
    expect(engine.playersToAct(state)).toEqual([0, 1]);
    expect(engine.legalActions(state, 2)).toEqual([]);
    expect(state.offers[2]).toEqual([]);
    state = engine.apply(state, 0, engine.legalActions(state, 0)[0]);
    state = engine.apply(state, 1, engine.legalActions(state, 1)[0]);
    expect(state.armies[2]).toBe(own);
    expect(engine.playersToAct(state)).toEqual([0]);
    expect(state.board.filter(piece => piece !== NOBODY)).toHaveLength(75);
  });

  it('should refuse setups against the rules', () => {
    const state = engine.start(3, createRandom(3));
    const layout = state.offers[0][0];
    const put = (kind: string, slot: number) => {
      const pieces = [...layout];
      const from = pieces.indexOf(kind);
      [pieces[from], pieces[slot]] = [pieces[slot], pieces[from]];
      return pieces.join('');
    };
    for (const wrong of [
      put('F', 0),
      put('M', 3),
      put('B', 2),
      layout.slice(1),
      layout.replace('8', '1'),
    ]) {
      expect(isLayoutLegal(wrong)).toBe(false);
      expect(() => engine.apply(state, 0, { type: 'setup', layout: wrong })).toThrow();
    }
  });

  it('should exchange two pieces only where both may stand', () => {
    const [layout] = engine.start(3, createRandom(3)).offers[0];
    expect(swap(layout, layout.indexOf('F'), 0)).toBeNull();
    expect(swap(layout, 0, layout.indexOf('F'))).toBeNull();
    const next = swap(layout, 0, 1)!;
    expect(next.slice(0, 2)).toBe(layout[1] + layout[0]);
    expect(swap(next, 0, 1)).toBe(layout);
  });

  it('should not allow moves before the start, nor setups after it', () => {
    const state = engine.start(3, createRandom(3));
    expect(() => engine.apply(state, 0, move(0, 6))).toThrow();
    const started = startedGame();
    expect(() => engine.apply(started, 0, { type: 'setup', layout: started.armies[0] })).toThrow();
    expect(() => engine.apply(started, 1, move(30, 36))).toThrow();
  });
});

describe('Moving', () => {
  it('should go one step by road, also on the diagonal into a camp', () => {
    const state = placed({ ...REST, '0:2,1': '5' });
    const from = nodeAt(0, 2, 1);
    expect(reach(state, from)).toEqual(
      [nodeAt(0, 1, 1), nodeAt(0, 2, 0), nodeAt(0, 2, 2), nodeAt(0, 3, 1)].sort((a, b) => a - b)
    );
  });

  it('should go along a railway to the next side, until something stands in the way', () => {
    const from = nodeAt(0, 3, 4);
    const corner = [2, 1, 0].map(row => nodeAt(0, row, 4));
    const beyond = [0, 1, 2, 3, 4].map(row => nodeAt(1, row, 0));
    const free = reach(placed({ ...REST, '0:3,4': '5' }), from);
    expect(free).toEqual(expect.arrayContaining([...corner, ...beyond, nodeAt(0, 4, 4)]));

    const rival = reach(placed({ ...REST, '0:3,4': '5', '1:1,0': '4' }), from);
    expect(rival).toContain(nodeAt(1, 1, 0));
    expect(rival).not.toContain(nodeAt(1, 2, 0));

    const own = reach(placed({ ...REST, '0:3,4': '5', '0:1,4': '4' }), from);
    expect(own).toContain(nodeAt(0, 2, 4));
    expect(own).not.toContain(nodeAt(0, 1, 4));
  });

  it('should reach both rivals through the middle', () => {
    const from = nodeAt(0, 0, 2);
    const reached = reach(placed({ ...REST, '0:0,2': '5' }), from);
    expect(reached).toEqual(
      expect.arrayContaining([
        CENTRE,
        CENTRE + 1,
        CENTRE + 2,
        nodeAt(1, 0, 2),
        nodeAt(2, 0, 2),
        nodeAt(0, 0, 0),
      ])
    );
    expect(reached).not.toContain(nodeAt(1, 0, 0));
  });

  it('should let only sappers change railways', () => {
    const from = nodeAt(0, 0, 1);
    const around = nodeAt(1, 4, 2);
    expect(reach(placed({ ...REST, '0:0,1': '5' }), from)).not.toContain(around);
    const sapper = reach(placed({ ...REST, '0:0,1': '9', '1:0,1': '5' }), from);
    expect(sapper).toContain(around);
    expect(sapper).toContain(nodeAt(1, 0, 1));
    expect(new Set(sapper).size).toBe(sapper.length);
  });

  it('should keep mines, flags and whatever stands in a headquarters in place', () => {
    const state = placed({ ...REST, '0:4,1': 'M', '0:5,3': '2' });
    expect(reach(state, nodeAt(0, 4, 1))).toEqual([]);
    expect(reach(state, nodeAt(0, 5, 1))).toEqual([]);
    expect(reach(state, nodeAt(0, 5, 3))).toEqual([]);
    expect(() => engine.apply(state, 0, move(nodeAt(0, 5, 3), nodeAt(0, 4, 3)))).toThrow();
    expect(() => engine.apply(state, 0, move(nodeAt(0, 4, 1), nodeAt(0, 4, 0)))).toThrow();
  });

  it('should not attack a piece in a camp', () => {
    const state = placed({ ...REST, '0:0,0': '1', '0:2,2': '7', [`1@${nodeAt(0, 1, 1)}`]: '9' });
    expect(reach(state, nodeAt(0, 0, 0))).not.toContain(nodeAt(0, 1, 1));
  });

  it('should refuse an empty point, a piece of somebody else and a place out of reach', () => {
    const state = placed({ ...REST });
    expect(() => engine.apply(state, 0, move(0, 1))).toThrow();
    expect(() => engine.apply(state, 0, move(nodeAt(1, 3, 2), nodeAt(1, 2, 2)))).toThrow();
    expect(() => engine.apply(state, 0, move(nodeAt(0, 3, 2), 0))).toThrow();
  });
});

describe('Clashes', () => {
  /** Side 0 attacks side 1 across the corner */
  const attack = (attacker: string, defender: string) => {
    const state = placed({ ...REST, '0:0,4': attacker, '1:0,0': defender });
    const next = engine.apply(state, 0, move(nodeAt(0, 0, 4), nodeAt(1, 0, 0)));
    return { state, next, left: next.board[nodeAt(1, 0, 0)] };
  };

  it('should leave the stronger piece and count what each side took', () => {
    const won = attack('3', '4');
    expect(kindOf(won.next, won.left)).toBe('3');
    expect(won.next.taken).toEqual([1, 0, 0]);
    expect(won.next.last).toMatchObject({ player: 0, met: { outcome: 'attacker' }, fell: [] });

    const lost = attack('4', '3');
    expect(lost.left).toBe(lost.state.board[nodeAt(1, 0, 0)]);
    expect(lost.next.taken).toEqual([0, 1, 0]);

    const both = attack('4', '4');
    expect(both.left).toBe(NOBODY);
    expect(both.next.taken).toEqual([1, 1, 0]);
    expect(both.next.clashes).toHaveLength(1);
    expect(both.next.board[nodeAt(0, 0, 4)]).toBe(NOBODY);
  });

  it('should never be undone, unlike a quiet move', () => {
    const { state } = attack('3', '4');
    expect(engine.revealed(state, move(nodeAt(0, 0, 4), nodeAt(1, 0, 0)))).toBe(true);
    expect(engine.revealed(state, move(nodeAt(0, 0, 4), nodeAt(0, 0, 3)))).toBe(false);
    expect(engine.revealed(state, { type: 'setup', layout: '' })).toBe(false);
  });
});

describe('Falling and winning', () => {
  it('should take a side off the board with its flag, and go on with the others', () => {
    const state = placed({ ...REST, [`0@${nodeAt(1, 4, 1)}`]: '8' });
    const next = engine.apply(state, 0, move(nodeAt(1, 4, 1), nodeAt(1, 5, 1)));
    expect(engine.isOut(next, 1)).toBe(true);
    expect(next.last!.fell).toEqual([1]);
    expect(next.board.filter(piece => piece >= ARMY_SIZE && piece < 2 * ARMY_SIZE)).toEqual([]);
    expect(engine.playersToAct(next)).toEqual([2]);
    expect(engine.result(next)).toBeNull();
    // The piece that took it now stands in a headquarters for good
    expect(kindOf(next, next.board[nodeAt(1, 5, 1)])).toBe('8');
    const later = engine.apply(next, 2, engine.legalActions(next, 2)[0]);
    expect(engine.playersToAct(later)).toEqual([0]);
    expect(reach(later, nodeAt(1, 5, 1))).toEqual([]);
  });

  it('should win with the last rival flag', () => {
    const state = placed({ ...REST, [`0@${nodeAt(2, 4, 1)}`]: '8' });
    state.out[1] = true;
    state.board = state.board.map(piece =>
      piece >= ARMY_SIZE && piece < 2 * ARMY_SIZE ? NOBODY : piece
    );
    const next = engine.apply(state, 0, move(nodeAt(2, 4, 1), nodeAt(2, 5, 1)));
    expect(engine.result(next)).toMatchObject({ winner: 0 });
    expect(engine.playersToAct(next)).toEqual([]);
    expect(engine.viewFor(next, 1)).toBe(next); // Everything may be seen now
  });

  it('should put out a side that has nothing left to move', () => {
    const state = placed({ ...REST, '0:0,4': '3', '1:0,0': '4' });
    state.board[nodeAt(1, 3, 2)] = NOBODY;
    const next = engine.apply(state, 0, move(nodeAt(0, 0, 4), nodeAt(1, 0, 0)));
    expect(next.out).toEqual([false, true, false]);
    expect(engine.playersToAct(next)).toEqual([2]);
  });

  it('should let the attacker win when the last two moving pieces take each other', () => {
    const state = placed({ '0:0,4': '4', '0:5,1': 'F', '1:0,0': '4', '1:5,1': 'F', '2:5,1': 'F' });
    const next = engine.apply(state, 0, move(nodeAt(0, 0, 4), nodeAt(1, 0, 0)));
    expect(engine.result(next)).toMatchObject({ winner: 0 });
    expect(next.last!.fell).toEqual([1, 2]);
  });

  it('should count what was taken after a long time without a clash', () => {
    const quiet = (taken: number[], out = [false, false, false]) => {
      const state = { ...placed({ ...REST }), quiet: QUIET_LIMIT - 1, taken, out };
      return engine.result(engine.apply(state, 0, move(nodeAt(0, 3, 2), nodeAt(0, 4, 2))));
    };
    expect(quiet([3, 5, 4])).toMatchObject({ winner: 1 });
    expect(quiet([3, 5, 5])).toMatchObject({ winner: null });
    // Whoever is out cannot win any more
    expect(quiet([3, 5, 2], [false, true, false])).toMatchObject({ winner: 0 });
  });

  it('should start counting again after a clash', () => {
    const state = { ...placed({ ...REST, '0:0,4': '3', '1:0,0': '4' }), quiet: QUIET_LIMIT - 1 };
    const next = engine.apply(state, 0, move(nodeAt(0, 0, 4), nodeAt(1, 0, 0)));
    expect(next.quiet).toBe(0);
    expect(engine.result(next)).toBeNull();
  });
});

describe('What each side sees', () => {
  const state = startedGame(4);

  it('should hide the other armies and their setups', () => {
    const view = engine.viewFor(state, 1);
    expect(view.armies).toEqual(['?'.repeat(25), state.armies[1], '?'.repeat(25)]);
    expect(engine.viewFor(state, null).armies).toEqual(Array(3).fill('?'.repeat(25)));

    const fresh = engine.start(3, createRandom(4));
    expect(engine.viewFor(fresh, 1).offers).toEqual([[], fresh.offers[1], []]);
    expect(engine.viewFor(fresh, null).offers).toEqual([[], [], []]);
    expect(engine.viewFor(fresh, 0).armies).toEqual(['', '', '']); // Who is ready is no secret
  });

  it('should be the same for two games that differ only in what is hidden', () => {
    const shuffled = {
      ...state,
      armies: state.armies.map((army, side) => (side === 1 ? army : mirror(army))),
    };
    expect(shuffled.armies).not.toEqual(state.armies);
    expect(engine.viewFor(shuffled, 1)).toEqual(engine.viewFor(state, 1));
  });

  it('should show everybody the flag of a side without its commander', () => {
    const before = placed({ ...REST, '0:0,4': '2', '1:0,0': '1' });
    expect(engine.viewFor(before, 2).armies[1]).toBe('?'.repeat(25));
    const bombed = placed({ ...REST, '0:0,4': 'B', '1:0,0': '1' });
    const next = engine.apply(bombed, 0, move(nodeAt(0, 0, 4), nodeAt(1, 0, 0)));
    const seen = engine.viewFor(next, 2).armies[1];
    expect(seen).toBe(`1${'?'.repeat(23)}F`);
  });
});
