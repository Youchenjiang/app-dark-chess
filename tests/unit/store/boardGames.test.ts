/**
 * Games that plug in: seats, turns, undo, records, saving and past games, whatever the rules are
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Action, State } from '../../helpers/secretGame';
import { isPlayUnfinished, useBoardGames } from '../../../src/store/boardGames';
import { findRecent, findUndoStep, playToText, textToPlay } from '../../../src/store/play';
import { findGame } from '../../../src/games';
import { createRandom } from '../../games/checkGame';

jest.mock('../../../src/games', () => {
  const { secretGame } = jest.requireActual('../../helpers/secretGame');
  const actual = jest.requireActual('../../../src/games');
  const games = [...actual.BOARD_GAMES, secretGame];
  return { BOARD_GAMES: games, findGame: (id: string) => games.find(({ id: i }) => i === id) };
});

const ID = 'secrets';
const storage = new Map<string, string>();
const store = () => useBoardGames.getState();
const play = () => store().plays[ID];
const state = () => play().state as State;
const act = (player: number, action: Action) => store().act(ID, player, action);
const flush = () => new Promise(resolve => setImmediate(resolve));
const pasts = () => [...storage.keys()].filter(key => key.startsWith('@tricrown:past-play:'));

const forget = () =>
  useBoardGames.setState({
    others: {},
    variants: {},
    records: {},
    pastPlays: [],
    plays: {},
    suggestion: null,
    lastGameId: null,
  });

beforeEach(() => {
  storage.clear();
  (AsyncStorage.getItem as jest.Mock).mockImplementation(async k => storage.get(k) ?? null);
  (AsyncStorage.setItem as jest.Mock).mockImplementation(async (k, v) => void storage.set(k, v));
  (AsyncStorage.removeItem as jest.Mock).mockImplementation(async k => void storage.delete(k));
  forget();
});

/** Everybody has hidden their number, and player 0 is about to play */
const begin = (...others: ('friend' | 'easy' | 'hard' | 'empty')[]) => {
  others.forEach((seat, index) => store().setOther(ID, index, seat));
  store().start(ID);
  state().numbers.forEach((_, player) => act(player, { hide: player + 1 }));
};

describe('Seats', () => {
  it('should keep the seats of each game, and somebody to play with', () => {
    store().start(ID);
    expect(play().seats).toEqual(['you', 'normal', 'normal']);
    store().setOther(ID, 1, 'empty');
    store().setOther(ID, 0, 'empty');
    expect(store().others[ID]).toEqual(['normal', 'empty']);
    store().start(ID);
    expect(play().seats).toEqual(['you', 'normal']);
    expect(state().numbers).toHaveLength(2);
    store().setOther('three-checkers', 0, 'friend');
    expect(store().others['three-checkers']).toEqual(['friend', 'normal']);
    store().rematch(ID);
    expect(play().seats).toEqual(['you', 'normal']);
    store().setOther('unknown', 0, 'hard');
    store().start('unknown');
    expect(Object.keys(store().plays)).toEqual([ID]);
  });
});

describe('Turns', () => {
  it('should let computers prepare while a person still does', () => {
    store().start(ID);
    store().playComputerTurn(ID);
    store().playComputerTurn(ID);
    expect(state().numbers).toEqual([0, 2, 2]);
    store().playComputerTurn(ID); // Nothing for them to do
    expect(play().steps).toHaveLength(2);
    // What they prepared is not to be seen
    expect(findRecent(findGame(ID)!, play())).toEqual([]);
  });

  it('should leave the game alone after an action that is not legal', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    begin('easy', 'easy');
    const before = play();
    act(1, { pass: true });
    expect(play()).toBe(before);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('should suggest something to the person only', () => {
    begin('easy', 'easy');
    store().suggest(ID);
    expect(store().suggestion).toEqual({ pass: true });
    act(0, { pass: true });
    expect(store().suggestion).toBeNull();
    store().suggest(ID);
    expect(store().suggestion).toBeNull();
  });
});

describe('Undo', () => {
  it('should go back to the last person, but never past something that was shown', () => {
    begin('friend', 'easy');
    act(0, { pass: true });
    const before = state();
    act(1, { pass: true });
    store().playComputerTurn(ID);
    expect(state().turn).toBe(0);
    expect(findRecent(findGame(ID)!, play()).map(({ player }) => player)).toEqual([2]);
    store().undo(ID);
    expect(state()).toBe(before);

    act(1, { guess: 1, at: 2 }); // Wrong, but now everybody knows
    expect(findUndoStep(findGame(ID)!, play())).toBe(-1);
    store().undo(ID);
    expect(state().turn).toBe(2);
  });
});

describe('Results', () => {
  it('should count one person against computers, and keep the game', () => {
    begin('hard', 'empty');
    act(0, { guess: 2, at: 1 });
    expect(store().records).toEqual({ 'secrets:2:hard': { wins: 1, losses: 0, draws: 0 } });
    expect(store().pastPlays[0]).toMatchObject({
      gameId: ID,
      ownColor: 'red',
      winnerColor: 'red',
      outcome: 'win',
    });
    expect(isPlayUnfinished(play())).toBe(false);

    begin();
    act(0, { pass: true });
    act(1, { guess: 1, at: 0 });
    expect(store().records['secrets:2:hard']).toEqual({ wins: 1, losses: 1, draws: 0 });
    expect(store().pastPlays[0]).toMatchObject({ outcome: 'loss', winnerColor: 'green' });

    begin();
    for (let turn = 0; turn < 10; turn++) act(turn % 2, { pass: true });
    expect(store().records['secrets:2:hard']).toEqual({ wins: 1, losses: 1, draws: 1 });
    expect(store().pastPlays[0]).toMatchObject({ outcome: 'draw', winnerColor: null });
  });

  it('should count a loss once, when the person is out, and keep the game if they leave', () => {
    begin('easy', 'hard');
    act(0, { pass: true });
    act(1, { guess: 1, at: 0 });
    const lost = { 'secrets:3:easy+hard': { wins: 0, losses: 1, draws: 0 } };
    expect(store().records).toEqual(lost);
    expect(store().pastPlays).toEqual([]);
    expect(findUndoStep(findGame(ID)!, play())).toBe(-1);
    act(2, { guess: 2, at: 1 });
    expect(store().records).toEqual(lost);
    expect(store().pastPlays).toHaveLength(1);

    begin('easy', 'hard');
    act(0, { pass: true });
    act(1, { guess: 1, at: 0 });
    store().rematch(ID);
    expect(store().pastPlays).toHaveLength(2);
    expect(store().pastPlays[0].outcome).toBe('loss');
  });

  it('should not count games with a friend', () => {
    begin('friend', 'empty');
    act(0, { guess: 2, at: 1 });
    expect(store().records).toEqual({});
    expect(store().pastPlays[0]).toMatchObject({ ownColor: null, outcome: 'win' });
  });
});

describe('Between launches', () => {
  it('should bring back every unfinished game and all choices', async () => {
    begin('hard', 'empty');
    act(0, { pass: true });
    store().start('three-checkers');
    for (let turn = 0; turn < 7; turn++) {
      const { state: position } = store().plays['three-checkers'];
      const { engine } = findGame('three-checkers')!;
      const [player] = engine.playersToAct(position);
      store().act('three-checkers', player, engine.legalActions(position, player)[0]);
    }
    store().setLastGame(ID);
    const { plays, others } = store();
    await flush();

    forget();
    await store().restore();
    for (const id of [ID, 'three-checkers']) {
      const { state: position, steps, seats } = store().plays[id];
      expect({ state: position, steps, seats }).toEqual({
        state: plays[id].state,
        steps: plays[id].steps,
        seats: plays[id].seats,
      });
    }
    expect(store().others).toEqual(others);
    expect(store().lastGameId).toBe(ID);
    act(1, { pass: true });
    store().undo(ID);
    expect(state().turn).toBe(0); // Back to the start of the person's turn
  });

  it('should play a past game back, keep twenty, and drop one it cannot read', async () => {
    begin('hard', 'empty');
    act(0, { guess: 2, at: 1 });
    const finished = play();
    await flush();
    expect(storage.has('@tricrown:play:secrets')).toBe(false);
    const past = await store().openPastPlay(store().pastPlays[0].id);
    expect(past).toMatchObject({ state: finished.state, steps: finished.steps });

    for (let i = 0; i < 22; i++) {
      begin();
      act(0, { guess: 2, at: 1 });
    }
    await flush();
    expect(store().pastPlays).toHaveLength(20);
    expect(pasts()).toHaveLength(20);

    const [{ id }] = store().pastPlays;
    storage.set(`@tricrown:past-play:${id}`, '{"version":1,"ga');
    expect(await store().openPastPlay(id)).toBeNull();
    expect(store().pastPlays).toHaveLength(19);
    expect(await store().openPastPlay('unknown')).toBeNull();

    // Another version of the positions
    const list = JSON.parse(storage.get('@tricrown:games')!);
    list.pastPlays[0].version = 9;
    list.pastPlays[1].gameId = 'gone';
    storage.set('@tricrown:games', JSON.stringify(list));
    forget();
    await store().restore();
    expect(store().pastPlays).toHaveLength(17);
  });

  it('should start clean when what was stored is damaged', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    storage.set('@tricrown:games', '{oops');
    storage.set('@tricrown:play:secrets', '{"version":1}');
    await store().restore();
    expect(store().plays).toEqual({});
    storage.set('@tricrown:games', JSON.stringify({ others: { secrets: 'all' } }));
    await store().restore();
    expect(store().others).toEqual({ secrets: ['normal', 'normal'] });
    (AsyncStorage.getItem as jest.Mock).mockRejectedValue(new Error('gone'));
    await store().restore();
    (AsyncStorage.setItem as jest.Mock).mockRejectedValue(new Error('full'));
    store().start(ID);
    await flush();
    expect(play()).toBeTruthy();
    warn.mockRestore();
  });
});

it('should write a whole game of 跳棋 in little room, and read it back exactly', () => {
  const game = findGame('three-checkers')!;
  const { engine } = game;
  const random = createRandom(5);
  let position = engine.start(3, random);
  const steps = [];
  while (!engine.result(position)) {
    const [player] = engine.playersToAct(position);
    const actions = engine.legalActions(position, player);
    const action = actions[Math.floor(random() * actions.length)];
    steps.push({ player, action, before: position });
    position = engine.apply(position, player, action);
  }
  const whole = {
    id: 4,
    gameId: game.id,
    seats: ['you', 'easy', 'easy'] as ('you' | 'easy')[],
    state: position,
    steps,
  };
  const text = playToText(game, whole);
  expect(text.length / steps.length).toBeLessThan(200);
  expect(textToPlay(game, text, 4)).toEqual(whole);
  expect(textToPlay({ ...game, version: 2 }, text, 4)).toBeNull();
});

describe('Boards to choose from', () => {
  const CHECKERS = 'three-checkers';
  const boardOf = () => (store().plays[CHECKERS].state as { size: string }).size;

  it('should start on the usual board, then on the chosen one, and remember it', async () => {
    store().start(CHECKERS);
    expect(boardOf()).toBe('small');
    store().setVariant(CHECKERS, 'large');
    expect(boardOf()).toBe('small'); // The game being played keeps its board
    store().rematch(CHECKERS);
    expect(boardOf()).toBe('small');
    store().start(CHECKERS);
    expect(boardOf()).toBe('large');

    await flush();
    forget();
    await store().restore();
    expect(store().variants).toEqual({ [CHECKERS]: 'large' });
    expect(boardOf()).toBe('large');
  });

  it('should start on the usual board when the chosen one is unknown', () => {
    store().setVariant(CHECKERS, 'gone');
    store().start(CHECKERS);
    expect(boardOf()).toBe('small');
    store().setVariant(ID, 'any');
    store().start(ID);
    expect(play().steps).toHaveLength(0);
  });
});
