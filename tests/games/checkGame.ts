/**
 * Checks that every game must pass, whatever its rules are. Use it in the game's own test:
 *
 *   describe('跳棋', () => checkGame(game, { games: 30, mostTurns: 600 }));
 */

import type { AnyGame } from '../../src/games';
import { GameDefinition, Level } from '../../src/games/types';
import { Step, readSentAction } from '../../src/store/play';

/** Small seeded generator, so a failing game can be played again */
export function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

interface Options {
  /** Random games for each number of players */
  games?: number;
  /** Every game has to end by itself within this many actions */
  mostTurns: number;
}

/** Throws when a value would change on its way through storage or to another phone */
function expectPlain(value: unknown): void {
  expect(JSON.parse(JSON.stringify(value))).toStrictEqual(value);
}

/** What a broken or unfriendly phone could send in place of an action */
function garble(action: unknown): unknown[] {
  const { ...parts } = action as Record<string, unknown>;
  const others = (value: unknown) => [
    ...[null, -1, 0.5, 1e9, 'x', '', {}, [], [value], true],
    ...(typeof value === 'number' ? [`${value}`] : []),
  ];
  return [
    ...[null, 5, 'x', {}, [], [action]],
    ...Object.keys(parts).flatMap(key => {
      const { [key]: value, ...rest } = parts;
      return [rest, ...others(value).map(other => ({ ...rest, [key]: other }))];
    }),
  ];
}

/** Games with countless actions list only some of them, and are asked about the others */
export function expectLegal<S, A>(
  { engine }: GameDefinition<S, A>,
  state: S,
  player: number,
  action: A
): void {
  if (!engine.isAllowed) expect(engine.legalActions(state, player)).toContainEqual(action);
  else expect(engine.isAllowed(state, player, action)).toBe(true);
}

export function checkGame<S, A>(game: GameDefinition<S, A>, options: Options): void {
  const { engine } = game;
  const { games = 20, mostTurns } = options;

  it('should offer a game for three', () => {
    expect(game.playerCounts).toContain(3);
    expect(game.id).toMatch(/^[a-z][a-z0-9-]*$/);
    expect([...game.name].length).toBeLessThanOrEqual(3);
  });

  it('should tell its boards apart, and say which one a game is on', () => {
    const ids = (game.variants ?? []).map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    if (ids.length === 0) return;
    const boardOf = (variant?: string) =>
      game.variantOf!(engine.start(3, createRandom(1), variant));
    expect(ids.map(boardOf)).toEqual(ids);
    expect([boardOf(), boardOf('unknown')]).toEqual([ids[0], ids[0]]);
    game.variants!.forEach(({ name, note }) => {
      expect([...name].length).toBeLessThanOrEqual(2);
      expect([...note].length).toBeLessThanOrEqual(5);
    });
  });

  const boards = game.variants?.map(({ id }) => id) ?? [undefined];
  const tables = game.playerCounts.flatMap(count =>
    boards.map(board => ({ count, board, on: board ? ` on ${board}` : '' }))
  );
  describe.each(tables)('with $count players$on', ({ count, board }) => {
    const players = Array.from({ length: count }, (_, player) => player);

    it('should start the same way from the same random numbers', () => {
      const [one, other] = [1, 1].map(seed => engine.start(count, createRandom(seed), board));
      expect(one).toEqual(other);
    });

    it('should play random games to an end, keeping every promise on the way', () => {
      for (let seed = 1; seed <= games; seed++) {
        const random = createRandom(seed);
        let state = engine.start(count, random, board);
        let turn = 0;
        for (; engine.result(state) === null; turn++) {
          if (turn >= mostTurns) throw new Error(`Game ${seed} did not end`);
          const acting = engine.playersToAct(state);
          expect(acting.length).toBeGreaterThan(0);
          const player = acting[Math.floor(random() * acting.length)];
          expect(engine.isOut(state, player)).toBe(false);

          const actions = engine.legalActions(state, player);
          expect(actions.length).toBeGreaterThan(0); // Nobody gets stuck
          if (engine.isAllowed) actions.forEach(each => expectLegal(game, state, player, each));
          const action = actions[Math.floor(random() * actions.length)];

          // Close looks are slow, so not at every turn
          if (turn % 7 === 0) {
            expectPlain(state);
            expectPlain(action);
            const view = engine.viewFor(state, player);
            expectPlain(view);
            expect(engine.legalActions(view, player)).toEqual(actions);
            [
              state,
              engine.viewFor(state, null),
              ...players.map(p => engine.viewFor(state, p)),
            ].forEach(seen =>
              expect([...game.describeAction(seen, player, action).text].length).toBeLessThan(6)
            );
            players.forEach(p =>
              expect([...game.describePlayer(state, p).text].length).toBeLessThan(6)
            );
          }

          const before = turn % 7 === 0 ? JSON.stringify(state) : null;
          const next = engine.apply(state, player, action);
          if (before) expect(JSON.stringify(state)).toBe(before);
          state = next;
        }
        const { winner } = engine.result(state)!;
        expect(engine.playersToAct(state)).toEqual([]);
        if (winner !== null) expect(engine.isOut(state, winner)).toBe(false);
      }
    });

    it('should refuse whatever is not a legal action, because it may come from another phone', () => {
      const random = createRandom(3);
      const plugIn = game as unknown as AnyGame;
      let state = engine.start(count, random);
      const steps: Step[] = [];
      for (let turn = 0; turn < 60 && engine.result(state) === null; turn++) {
        const [player] = engine.playersToAct(state);
        const actions = engine.legalActions(state, player);
        const action = actions[Math.floor(random() * actions.length)];
        const read = (sent: unknown) => readSentAction(plugIn, { state, steps }, player, sent);
        expect(read(JSON.parse(JSON.stringify(action)))).toEqual(action);
        garble(action).forEach(sent => {
          const taken = read(sent);
          if (taken !== null) expectLegal(game, state, player, taken as A);
        });
        steps.push({ player, action, before: state });
        state = engine.apply(state, player, action);
      }
    });

    it('should explain itself on a few cards of one short line each', () => {
      const { cards, details } = game.rules(count, board);
      expect(cards.length).toBeGreaterThanOrEqual(3);
      expect(cards.length).toBeLessThanOrEqual(5);
      cards.forEach(({ line }) => expect([...line].length).toBeLessThanOrEqual(11));
      details.forEach(line => expect([...line].length).toBeLessThanOrEqual(15));
      const lines = [...cards.map(card => card.line), ...details];
      expect(new Set(lines).size).toBe(lines.length);
    });

    it.each<Level>(['easy', 'normal', 'hard'])(
      'should have a %s computer that plays legally',
      level => {
        const random = createRandom(7);
        let state = engine.start(count, random, board);
        for (let turn = 0; turn < 24 && engine.result(state) === null; turn++) {
          const [player] = engine.playersToAct(state);
          const deadline = Date.now() + 60;
          const action = game.chooseAction(engine.viewFor(state, player), player, level, {
            random,
            isPastDeadline: () => Date.now() > deadline,
            recent: [],
          });
          expect(Date.now() - deadline).toBeLessThan(400); // Stops when told to
          expectLegal(game, state, player, action);
          state = engine.apply(state, player, action);
        }
      }
    );
  });
}
