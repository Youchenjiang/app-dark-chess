/**
 * Promises kept towards players from outside the app, in every game
 */

import { OPEN_GAMES, findOpenGame } from '../../src/bots/games';
import type { OpenGame } from '../../src/bots/openGame';
import type { OpenTurn } from '../../src/bots/format';
import { Foul, Referee, createLookingTurn } from '../../src/bots/referee';
import { guideFor } from '../../src/bots/guide';
import daMa from '../../src/games/da-ma';
import threeCheckers from '../../src/games/three-checkers';
import threeLuzhanqi from '../../src/games/three-luzhanqi';
import threeReversi from '../../src/games/three-reversi';
import threeXiangqi from '../../src/games/three-xiangqi';
import type { GameDefinition } from '../../src/games/types';
import { createRandom } from '../games/checkGame';

const TABLES = OPEN_GAMES.flatMap(game =>
  (game.boards ?? [null]).flatMap(board =>
    game.playerCounts.map((players): [string, number, OpenGame] => [
      board ? `${game.id} ${board.id}` : game.id,
      players,
      board ? game.onBoard!(board.id)! : game,
    ])
  )
);

/** Play random moves, looking at every turn on the way */
function playRandomly(
  game: OpenGame,
  players: number,
  seed: number,
  onTurn: (turn: OpenTurn, referee: Referee) => void
): Referee {
  const random = createRandom(seed);
  const referee = new Referee(game, players, random);
  for (let you = referee.toAct; you !== null; you = referee.toAct) {
    const turn = referee.turnFor(you);
    onTurn(turn, referee);
    // Captures more often than not, or some games take very long
    const hits = turn.moves.filter(move => move.takes);
    const choices = hits.length > 0 && random() < 0.7 ? hits : turn.moves;
    referee.answer(you, choices[Math.floor(random() * choices.length)]);
  }
  return referee;
}

describe.each(TABLES)('%s with %i players', (_id, players, game) => {
  it('should play whole games on what a player is told', () => {
    for (let seed = 1; seed <= 3; seed++) {
      const map = game.map(players);
      const referee = playRandomly(game, players, seed, turn => {
        expect(turn.version).toBe(1);
        expect(turn.cells).toHaveLength(map.cells.length);
        expect(turn.sides).toHaveLength(players);
        expect(turn.moves.length).toBeGreaterThan(0);
        turn.moves.forEach((move, i) => {
          expect(move.id).toBe(i);
          expect(move.text).not.toContain('undefined');
          const ways = [move.flip, move.place, move.layout, move.from].filter(v => v !== undefined);
          expect(ways).toHaveLength(1);
          expect(move.to === undefined).toBe(move.from === undefined);
          if (move.takes) expect(turn.cells[move.to!]).toEqual(move.takes);
        });
        turn.last.forEach(({ player }) => expect(player).not.toBe(turn.you));
      });
      expect(referee.result).not.toBeNull();
      expect(referee.turnFor(0).moves).toEqual([]);
    }
  });

  it('should take a number, a move, or the part of a move that matters', () => {
    const start = () => new Referee(game, players, createRandom(5));
    const you = start().toAct!;
    const [, move] = start().turnFor(you).moves;
    const rest = { from: move.from, to: move.to, die: move.die, flip: move.flip };
    const results = [1, { id: 1 }, move, { ...rest, place: move.place, layout: move.layout }].map(
      answer => {
        const referee = start();
        const before = referee.step;
        referee.answer(you, answer);
        expect(referee.step).toBeGreaterThan(before);
        return referee.viewFor(you);
      }
    );
    results.forEach(view => expect(view).toEqual(results[0]));
  });

  it('should refuse anything else and change nothing', () => {
    const referee = new Referee(game, players, createRandom(5));
    const you = referee.toAct!;
    const before = JSON.stringify(referee.viewFor(you));
    const { step } = referee;
    const wrong = [-1, 1e9, 0.5, NaN, null, undefined, 'a1', {}, [], { flip: 999 }, { layout: 7 }];
    for (const answer of [...wrong, { from: 0, to: 0 }, { layout: 'x' }, { id: '0' }]) {
      expect(() => referee.answer(you, answer)).toThrow(Foul);
    }
    expect(() => referee.answer((you + 1) % players, 0)).toThrow('還沒輪到你');
    expect(JSON.stringify(referee.viewFor(you))).toBe(before);
    expect(referee.step).toBe(step);
  });

  it('should have computers of its own at every level', () => {
    for (const level of ['easy', 'normal', 'hard'] as const) {
      const referee = new Referee(game, players, createRandom(2));
      for (let i = 0; i < 9; i++) referee.playComputer(referee.toAct!, level, 5);
      expect(referee.step).toBeGreaterThanOrEqual(9); // Dice are thrown in between
      expect(referee.marks.length).toBeGreaterThan(0);
    }
  });

  it('should draw the board and explain itself', () => {
    const referee = new Referee(game, players, createRandom(2));
    expect(referee.draw(0)).not.toContain('undefined');
    const guide = guideFor(game, players);
    expect(guide).toContain(game.name);
    expect(guide).toContain('play(turn)');
    expect(guide).not.toMatch(/undefined|\[object/);
    expect(guideFor(game, players)).toBe(guide);
  });
});

describe('looking ahead', () => {
  const open = TABLES.filter(([, , game]) => game.canLookAhead);

  it.each(open)('should foretell what happens in %s with %i', (_id, players, game) => {
    let compared = 0;
    let turnBefore: { expected: unknown } | null = null;
    const random = createRandom(8);
    const referee = new Referee(game, players, random);
    for (let you = referee.toAct; you !== null && compared < 60; you = referee.toAct) {
      const view = referee.viewFor(you);
      const turn = createLookingTurn(game, players, view, you, referee.step, []);
      const real = referee.turnFor(you);
      if (turnBefore) {
        expect(JSON.parse(JSON.stringify({ ...real, last: 0 }))).toEqual(turnBefore.expected);
        compared++;
      }
      const move = real.moves[Math.floor(random() * real.moves.length)];
      if (move.flip === undefined) {
        const next = turn.after(move);
        // Dice are thrown in between, and nobody can tell how they fall
        const isKnown = !next.moves.some(reply => reply.throw);
        if (!isKnown) expect(() => next.after(0)).toThrow('不能先試走');
        turnBefore = isKnown
          ? { expected: JSON.parse(JSON.stringify({ ...next, last: 0 })) }
          : null;
        expect(next.last).toHaveLength(1);
      } else {
        expect(() => turn.after(move)).toThrow('不能先試走');
        turnBefore = null;
      }
      referee.answer(you, move.id);
      if (referee.toAct === null) break;
    }
    expect(compared).toBeGreaterThan(5);
  });
});

describe('dice', () => {
  const game = findOpenGame('da-ma')!;

  it('should be thrown without asking, and told to the others', () => {
    playRandomly(game, 3, 3, turn => {
      expect(turn.dice!.length).toBeGreaterThan(0);
      expect(turn.moves.every(({ throw: isThrow }) => isThrow === undefined)).toBe(true);
      turn.moves.forEach(({ die, from, to, nearer }) => {
        expect(turn.dice).toContain(die);
        expect(turn.counts![turn.you][from!]).toBeGreaterThan(0);
        expect(to! - from!).toBe(nearer);
      });
      // Whoever played in between threw first
      turn.last.forEach((event, i) => {
        if (event.die === undefined) expect(event.dice).toHaveLength(3);
        else
          expect(turn.last.slice(0, i).some(({ dice }) => dice?.includes(event.die!))).toBe(true);
      });
    });
  });

  it('should not be foretold: the view keeps quiet about where they come from', () => {
    const referee = new Referee(game, 3, createRandom(4));
    expect(referee.viewFor(0)).toMatchObject({ seed: 0 });
    expect(JSON.stringify(referee.turnFor(0))).not.toContain('seed');
  });
});

describe('what stays hidden', () => {
  it.each(['three-kingdoms', 'classic'])('should not tell what lies face down in %s', id => {
    const game = findOpenGame(id)!;
    const [players] = game.playerCounts;
    const referee = new Referee(game, players, createRandom(4));
    for (let i = 0; i < 20; i++) referee.playComputer(referee.toAct!, 'easy', 5);
    const state = (referee as unknown as { state: any }).state;

    // Another deal that looks the same from outside: two hidden pieces of different kinds swapped
    const hidden = state.board.flatMap((p: any, i: number) => (p && !p.isRevealed ? [i] : []));
    const first = hidden[0];
    const second = hidden.find((i: number) => state.board[i].type !== state.board[first].type);
    const board = [...state.board];
    board[first] = { ...state.board[second], id: state.board[first].id };
    board[second] = { ...state.board[first], id: state.board[second].id };
    const other = { ...state, board };

    for (let player = 0; player < players; player++) {
      expect(game.viewFor(other, player)).toEqual(game.viewFor(state, player));
    }
    const turn = referee.turnFor(0);
    hidden.forEach((i: number) =>
      expect(turn.cells[i]).toEqual({ owner: null, color: null, kind: '?' })
    );
    const count = turn.unseen!.reduce((sum, piece) => sum + piece.count, 0);
    expect(count).toBe(hidden.length);
  });

  it('should never name a rival piece in 軍棋, nor how somebody set up', () => {
    const game = findOpenGame('three-luzhanqi')!;
    playRandomly(game, 3, 6, (turn, referee) => {
      for (let viewer = 0; viewer < 3; viewer++) {
        const seen = viewer === turn.you ? turn : referee.turnFor(viewer);
        const shown = seen.cells.filter(p => p && p.owner !== viewer && p.kind !== '?');
        // A flag stands open once its commander has fallen
        shown.forEach(piece => expect(['1', 'F']).toContain(piece!.kind));
        seen.last.forEach(event => {
          expect(event).not.toHaveProperty('layout');
          if (event.takes && event.takes.owner !== viewer) expect(event.takes.kind).toBe('?');
        });
      }
    });
  });

  it('should accept a setup of one’s own in 軍棋, once', () => {
    const game = findOpenGame('three-luzhanqi')!;
    const referee = new Referee(game, 3, createRandom(1));
    const listed = referee.turnFor(0).moves.map(move => move.layout!);
    // Two different ranks on the front row may always change places
    const [a, ...others] = [...listed[0]];
    const j = others.findIndex((kind, i) => i < 4 && kind !== a);
    const own = [others[j], ...others.map((kind, i) => (i === j ? a : kind))].join('');
    expect(listed).not.toContain(own);
    referee.answer(0, { layout: own });
    expect(
      referee
        .turnFor(0)
        .cells.filter(p => p?.owner === 0)
        .map(p => p!.kind)
        .join('')
    ).toBe(own);
    referee.answer(1, 0);
    referee.answer(2, 0);
    expect(() => referee.answer(0, { layout: own })).toThrow(Foul);
  });
});

it('should use the colours that the boards use', () => {
  for (const definition of [daMa, threeCheckers, threeLuzhanqi, threeReversi, threeXiangqi]) {
    const game = findOpenGame(definition.id)!;
    expect(game.name).toBe(definition.name);
    expect(game.playerCounts).toEqual(definition.playerCounts);
    const { variants = [], variantOf } = definition as GameDefinition<any, any>;
    expect(game.boards ?? []).toEqual(
      variants.map(({ id, name, note }) => ({ id, name: `${name} ${note}` }))
    );
    for (const { id } of variants) {
      const own = game.onBoard!(id)!.start(3, createRandom(1));
      expect(own).toEqual(definition.engine.start(3, createRandom(1), id));
      expect(game.boardOf!(own)).toBe(variantOf!(own));
    }
    for (const players of definition.playerCounts) {
      const state = definition.engine.start(players, createRandom(1)) as never;
      game
        .read(state)
        .sides.forEach(({ color }, player) =>
          expect(color).toBe(definition.describePlayer(state, player).color)
        );
    }
  }
});
