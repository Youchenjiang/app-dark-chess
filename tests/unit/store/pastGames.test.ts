/**
 * Past games: what is kept, that they come back exactly as they were, and that nothing damaged
 * gets through
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as engine from '../../../src/core/GameEngine';
import { Player } from '../../../src/store/seats';
import { GAME_MODES } from '../../../src/core/GameModes';
import { Match } from '../../../src/core/types';
import { NO_CHEAT, useGameStore } from '../../../src/store/gameStore';
import {
  PAST_GAMES_LIMIT,
  gameToText,
  textToGame,
  textToPastGames,
} from '../../../src/store/pastGames';
import { describeOutcome, describePastSetup, describeWhen } from '../../../src/ui/labels';

const storage = new Map<string, string>();
const store = () => useGameStore.getState();
const flush = () => new Promise(resolve => setImmediate(resolve));
const bodies = () => [...storage.keys()].filter(key => key.startsWith('@dark-chess:past-game:'));

beforeEach(() => {
  storage.clear();
  (AsyncStorage.getItem as jest.Mock).mockImplementation(async k => storage.get(k) ?? null);
  (AsyncStorage.setItem as jest.Mock).mockImplementation(async (k, v) => void storage.set(k, v));
  (AsyncStorage.removeItem as jest.Mock).mockImplementation(async k => void storage.delete(k));
  useGameStore.setState({
    others: ['friend', 'friend'],
    teamsUp: false,
    cheats: false,
    cheat: NO_CHEAT,
    match: null,
    history: [],
    pastGames: [],
    error: null,
  });
});

/** Classic has no limit on turns, and random players can miss each other forever */
const MOST_TURNS = 500;

/** Play random legal actions, for everybody, until the game is over or `isDone` says so */
function playOn(isDone: () => boolean = () => false): void {
  for (let turn = 0; store().match!.status !== 'ended' && !isDone() && turn < MOST_TURNS; turn++) {
    const legal = engine.getLegalMoves(store().match!);
    const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];
    const capture = pick(legal.captures);
    const move = pick(legal.moves);
    if (capture) store().capturePiece(capture.fromIndex, capture.toIndex);
    else if (legal.flips.length > 0 && (turn % 2 === 0 || !move))
      store().flipPiece(pick(legal.flips));
    else store().movePiece(move.fromIndex, move.toIndex);
  }
}

/** A whole random game with the chosen mode and players */
function playGame(): void {
  do {
    store().newMatch();
    playOn();
  } while (store().match!.status !== 'ended');
}

describe.each(Object.values(GAME_MODES).map(mode => [mode.name, mode] as const))(
  'A finished game of %s',
  (_name, mode) => {
    it('should come back position by position, without asking the rules', () => {
      for (let game = 0; game < 8; game++) {
        useGameStore.setState({
          others: mode.playerCount === 2 ? ['friend', 'empty'] : ['friend', 'friend'],
        });
        playGame();
        const { match, history } = store();
        const text = gameToText({ match: match!, history });
        // Small enough for twenty of them on a phone
        expect(text.length / history.length).toBeLessThan(400);

        // As if every rule had changed since
        const execute = jest.spyOn(engine, 'executeAction').mockImplementation(() => {
          throw new Error('Asked the rules');
        });
        const replay = textToGame(text)!;
        execute.mockRestore();
        expect(replay.history).toHaveLength(history.length);
        [...history, match!].forEach((position, i) =>
          expect((replay.history[i] ?? replay.match) as Match).toEqual(position)
        );
      }
    });
  }
);

describe('The list', () => {
  it('should keep the latest games, drop the oldest, and survive a relaunch', async () => {
    useGameStore.setState({ others: ['friend', 'empty'] });
    for (let game = 0; game < PAST_GAMES_LIMIT + 2; game++) {
      playGame();
    }
    await flush();
    expect(store().pastGames).toHaveLength(PAST_GAMES_LIMIT);
    expect(bodies()).toHaveLength(PAST_GAMES_LIMIT);

    const kept = store().pastGames;
    const { match, history } = store();
    useGameStore.setState({ pastGames: [], match: null, history: [] });
    await store().restore();
    expect(store().pastGames).toEqual(kept);
    const newest = await store().openPastGame(kept[0].id);
    expect(newest).toMatchObject({ match, history, seats: ['you', 'friend'], matchCheat: null });
  });

  it('should say how each game went', () => {
    useGameStore.setState({ others: ['friend', 'empty'] });
    playGame();
    const [game] = store().pastGames;
    expect(describeOutcome(game)).toMatch(/^([紅黑]方贏|和)$/);
    expect(describePastSetup(game)).toBe('經典暗棋・朋友');

    const own = {
      ...game,
      ownColor: 'red' as const,
      seats: ['you', 'hard', 'hard'] as Player[],
      cheat: NO_CHEAT,
    };
    expect(describePastSetup({ ...own, modeId: 'three-kingdoms', teamsUp: true })).toBe(
      '暗棋・困難・聯手・作弊'
    );
    expect(describePastSetup({ ...game, seats: ['you', 'friend', 'easy'] })).toBe(
      '經典暗棋・朋友・簡單'
    );
    expect(describeOutcome({ ...own, outcome: 'win' })).toBe('贏');
    expect(describeOutcome({ ...own, outcome: 'loss' })).toBe('輸');
    expect(describeOutcome({ ...own, outcome: 'draw' })).toBe('和');

    const now = new Date(2027, 0, 1, 9, 5).getTime();
    expect(describeWhen(now, now)).toBe('今天 9:05');
    expect(describeWhen(new Date(2026, 11, 31, 23, 40).getTime(), now)).toBe('昨天 23:40');
    expect(describeWhen(new Date(2026, 11, 30, 23, 40).getTime(), now)).toBe('12/30');
  });

  it('should keep a game the person was knocked out of, but not one left before it was decided', () => {
    useGameStore.setState({ others: ['easy', 'easy'] });
    const isOut = () =>
      !store().match!.activeFactions.includes(store().match!.playerFactionMap[0]!);
    const isDecided = () => store().match!.status === 'in-progress' && isOut();

    store().newMatch();
    store().flipPiece(0);
    store().newMatch();
    expect(store().pastGames).toEqual([]);

    let isFound = false;
    for (let game = 0; game < 60 && !isFound; game++) {
      useGameStore.setState({ pastGames: [] });
      store().newMatch();
      playOn(isDecided);
      isFound = store().match!.status !== 'ended';
    }
    expect(isFound).toBe(true);
    const { match } = store();
    expect(store().pastGames).toEqual([]);
    store().rematch();
    expect(store().pastGames).toHaveLength(1);
    expect(store().pastGames[0]).toMatchObject({ outcome: 'loss', winnerColor: null });
    expect(store().match).not.toBe(match);
  });
});

describe('Damaged storage', () => {
  it('should leave out a game that cannot be read, without a fuss', async () => {
    useGameStore.setState({ others: ['friend', 'empty'] });
    playGame();
    await flush();
    const [{ id }] = store().pastGames;
    storage.set(bodies()[0], '{"version":1,"modeId":"cla');
    expect(await store().openPastGame(id)).toBeNull();
    expect(store().pastGames).toEqual([]);
    await flush();
    expect(bodies()).toEqual([]);
    expect(await store().openPastGame('unknown')).toBeNull();
  });

  it('should refuse anything that does not add up', () => {
    playGame();
    const { match, history } = store();
    const good = gameToText({ match: match!, history });
    const change = (edit: (saved: any) => void) => {
      const saved = JSON.parse(good);
      edit(saved);
      return textToGame(JSON.stringify(saved));
    };
    expect(change(() => {})).not.toBeNull();
    expect(textToGame(null)).toBeNull();
    expect(textToGame('nonsense')).toBeNull();
    expect(change(s => (s.version = 99))).toBeNull();
    expect(change(s => (s.modeId = 'chess'))).toBeNull();
    expect(change(s => s.start.board.pop())).toBeNull();
    expect(change(s => (s.start.factions = []))).toBeNull();
    expect(change(s => delete s.steps)).toBeNull();
    expect(change(s => (s.steps[0].action.fromIndex = 99))).toBeNull();
    expect(
      change(s => (s.steps[0].action = { ...s.steps[0].action, type: 'capture', toIndex: 99 }))
    ).toBeNull();
  });

  it('should show only the lines it understands', () => {
    playGame();
    const [game] = store().pastGames;
    expect(textToPastGames(null)).toEqual([]);
    expect(textToPastGames('oops')).toEqual([]);
    expect(textToPastGames('{}')).toEqual([]);
    const lines = [null, 3, { ...game, modeId: 'chess' }, { ...game, endedAt: 'today' }, game];
    expect(textToPastGames(JSON.stringify(lines))).toEqual([game]);

    // Written before every seat had its own level
    const old = { ...game, seats: ['human', 'computer'], level: 'hard' };
    const [read] = textToPastGames(JSON.stringify([old, { ...game, seats: ['nobody'] }]));
    expect(read).toEqual({ ...game, seats: ['you', 'hard'] });
  });
});
