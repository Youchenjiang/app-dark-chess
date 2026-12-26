/**
 * Plays the games that plug in through what is on the screen: one open game, and a tiny one with
 * secrets, everybody preparing at once, and people knocked out
 */

import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import App from '../../App';
import { findGame } from '../../src/games';
import { useBoardGames } from '../../src/store/boardGames';
import { useGameStore } from '../../src/store/gameStore';
import { useOnlineStore } from '../../src/store/onlineStore';
import type { SeatState } from '../../src/net/room';
import type { Step } from '../../src/store/play';
import type { Player, Seat } from '../../src/store/seats';
import type { State } from '../helpers/secretGame';

jest.mock('../../src/games', () => {
  const { secretGame } = jest.requireActual('../helpers/secretGame');
  const actual = jest.requireActual('../../src/games');
  const games = [...actual.BOARD_GAMES, secretGame];
  return { BOARD_GAMES: games, findGame: (id: string) => games.find(({ id: i }) => i === id) };
});

const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));
const press = (text: string) => fireEvent.press(screen.getByText(text));
const pressIcon = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const does = (action: object) => fireEvent.press(screen.getByTestId(JSON.stringify(action)));
const numbers = () => screen.getByTestId('numbers').props.children;
const secrets = () => useBoardGames.getState().plays.secrets;

beforeEach(() => {
  jest.useFakeTimers();
  useGameStore.setState({ introducedModeIds: ['secrets', 'three-checkers'], match: null });
  useBoardGames.setState({
    others: {},
    variants: {},
    records: {},
    pastPlays: [],
    plays: {},
    apart: null,
    suggestion: null,
    lastGameId: null,
  });
});
afterEach(() => jest.useRealTimers());

async function openTable(name: string, others: Seat[]) {
  render(<App />);
  await act(async () => {});
  act(() => useBoardGames.setState({ others: { secrets: others, 'three-checkers': others } }));
  press(name);
}

/** The two buttons under the table, the big one first */
const startButtons = () =>
  screen.getAllByText(/^(繼續|新的一局)$/).map(text => text.props.children);

it.each(['three-checkers', 'three-xiangqi', 'three-luzhanqi', 'three-reversi', 'tan-qi'])(
  'should put a new game first in %s once somebody else sits down, until they are back',
  async id => {
    const { name } = findGame(id)!;
    await openTable(name, ['normal', 'normal']);
    act(() => {
      const { start, setOther } = useBoardGames.getState();
      setOther(id, 0, 'normal');
      start(id);
      const { plays } = useBoardGames.getState();
      const step = { player: 0, action: null, before: plays[id].state };
      useBoardGames.setState({ plays: { [id]: { ...plays[id], steps: [step] } } });
    });
    expect(startButtons()).toEqual(['繼續', '新的一局']);
    act(() => useBoardGames.getState().setOther(id, 1, 'friend'));
    expect(startButtons()).toEqual(['新的一局', '繼續']);
    act(() => useBoardGames.getState().setOther(id, 1, 'hard'));
    expect(startButtons()).toEqual(['新的一局', '繼續']);
    act(() => useBoardGames.getState().setOther(id, 1, 'normal'));
    expect(startButtons()).toEqual(['繼續', '新的一局']);
  }
);

describe('跳棋', () => {
  it('should play against computers, undo, and go on from the home screen', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0); // The person starts
    await openTable('跳棋', ['normal', 'normal']);
    press('開始');
    expect(screen.getByText('走到對面同色的角')).toBeTruthy();
    pressIcon('提示');
    const { suggestion } = useBoardGames.getState();
    const { from, to } = suggestion as { from: number; to: number };
    expect(screen.getByTestId(`suggested-${to}`)).toBeTruthy();
    fireEvent.press(screen.getByTestId(`cell-${from}`));
    fireEvent.press(screen.getByTestId(`cell-${to}`));
    expect(screen.getByText('電腦在想…')).toBeTruthy();
    wait(800);
    wait(800);
    expect(screen.getByText(/^電腦一.+ 電腦二.+/)).toBeTruthy();
    expect(useBoardGames.getState().plays['three-checkers'].steps).toHaveLength(3);
    pressIcon('悔棋');
    expect(useBoardGames.getState().plays['three-checkers'].steps).toHaveLength(0);

    fireEvent.press(screen.getByTestId(`cell-${from}`));
    fireEvent.press(screen.getByTestId(`cell-${to}`));
    pressIcon('選單');
    press('繼續跳棋');
    expect(screen.getByTestId('cell-0')).toBeTruthy();
    pressIcon('選單');
    press('跳棋');
    press('新的一局');
    press('重新開始');
    expect(useBoardGames.getState().plays['three-checkers'].steps).toHaveLength(0);
    jest.restoreAllMocks();
  });

  it('should show the rules before the first game, and in the menu afterwards', async () => {
    useGameStore.setState({ introducedModeIds: [] });
    await openTable('跳棋', ['easy', 'easy']);
    press('開始');
    wait(3000);
    expect(useBoardGames.getState().plays['three-checkers'].steps).toHaveLength(0);
    expect(screen.getByText('走到旁邊的空洞')).toBeTruthy();
    press('開始玩');
    pressIcon('玩法');
    expect(screen.getByText('走到旁邊的空洞')).toBeTruthy();
    press('知道了');
    pressIcon('選單');
    pressIcon('玩法');
    expect(screen.getByText('走到旁邊的空洞')).toBeTruthy();
  });
});

describe('彈棋', () => {
  const play = () => useBoardGames.getState().plays['tan-qi'];
  /** The person begins, everybody is ready, and only these pieces are left */
  async function openAt(places: Record<number, [number, number]>) {
    jest.spyOn(Math, 'random').mockReturnValue(0);
    useGameStore.setState({ introducedModeIds: ['tan-qi'] });
    await openTable('彈棋', ['normal', 'normal']);
    press('開始');
    act(() => {
      const state = play().state as { spots: unknown[] };
      const spots = state.spots.map((_, piece) => places[piece] ?? null);
      const ready = [true, true, true];
      const now = { ...play(), state: { ...state, spots, ready, round: 2, count: 3 }, steps: [] };
      useBoardGames.setState({ plays: { 'tan-qi': now } });
    });
  }
  const isOff = (name: string) =>
    screen.getByRole('button', { name }).props.accessibilityState.disabled;
  const shoot = () =>
    act(() => useBoardGames.getState().act('tan-qi', 0, { piece: 1, dx: 200, dy: 0 }));
  afterEach(() => jest.restoreAllMocks());

  it('should keep the news to itself until the board has shown the shot', async () => {
    await openAt({ 1: [0, 0], 5: [700, 0], 6: [0, -500], 10: [0, 500] });
    expect(screen.getAllByText('剩 1')).toHaveLength(2);
    shoot();
    expect(screen.getByText('剩 2')).toBeTruthy();
    expect(screen.queryByText(/電腦在想/)).toBeNull();
    expect(isOff('提示')).toBe(true);
    wait(300);
    expect(play().steps).toHaveLength(1); // The computers wait too
    wait(3000);
    expect(screen.queryByText('剩 2')).toBeNull();
    expect(screen.getByText('電腦在想…')).toBeTruthy();
    wait(800);
    expect(play().steps).toHaveLength(2);
  });

  it('should show who won only after the last shot', async () => {
    await openAt({ 1: [0, 0], 5: [700, 0] });
    shoot();
    wait(400);
    expect(screen.queryByText('結束')).toBeNull();
    wait(3000);
    expect(screen.getByText('結束')).toBeTruthy();
    wait(2000);
    expect(screen.getByText('你贏了！')).toBeTruthy();
    press('回顧');
    pressIcon('從頭');
    pressIcon('播放');
    wait(900);
    expect(screen.getByText('1／1 步')).toBeTruthy();
  });
});

describe('A game with secrets', () => {
  it('should cover the board while the phone goes from one person to the next', async () => {
    await openTable('猜數', ['friend', 'normal']);
    press('開始');
    wait(10);
    expect(screen.getByTestId('pass-phone')).toBeTruthy();
    expect(screen.getByText('換玩家一')).toBeTruthy();
    expect(screen.queryByTestId('numbers')).toBeNull();
    press('看棋盤');
    does({ hide: 3 });
    // The computer may prepare meanwhile, without anyone seeing what
    expect(numbers()).toBe('3,0,0');
    wait(5000);
    expect(screen.getByText('換玩家二')).toBeTruthy();
    expect(screen.queryByTestId('numbers')).toBeNull();
    press('看棋盤');
    expect(numbers()).toMatch(/^-1,0,/);
    does({ hide: 1 });
    wait(5000);
    press('看棋盤');
    expect((secrets().state as State).numbers).toEqual([3, 1, 2]);
    expect(numbers()).toBe('3,-1,-1');
    expect(screen.getByTestId('looks').props.children).toBe('0 0 ');
    fireEvent.press(screen.getByLabelText('綠方，玩家二，藏 ?'));
    expect(screen.getByText('數字 -1')).toBeTruthy();
    press('知道了');

    // Leaving and coming back covers it again
    pressIcon('選單');
    press('繼續猜數');
    wait(10);
    expect(screen.getByTestId('pass-phone')).toBeTruthy();
  });

  it('should not take back what was shown, and say why', async () => {
    await openTable('猜數', ['normal', 'normal']);
    press('開始');
    does({ hide: 1 });
    wait(800);
    wait(800);
    does({ guess: 1, at: 1 });
    pressIcon('悔棋');
    expect(screen.getByText('結果出來了，不能悔棋')).toBeTruthy();
    expect((secrets().state as State).turn).toBe(1);
  });

  it('should ask whoever is out whether to watch, then show everything at the end', async () => {
    await openTable('猜數', ['normal', 'normal']);
    press('開始');
    does({ hide: 1 });
    wait(800);
    wait(800);
    does({ pass: true });
    act(() => useBoardGames.getState().act('secrets', 1, { guess: 1, at: 0 }));
    wait(5000);
    const { length } = secrets().steps;
    expect(screen.getAllByText('你出局了').length).toBeGreaterThan(0);
    wait(5000);
    expect(secrets().steps).toHaveLength(length); // The computers wait for the answer
    press('看完這局');
    for (let i = 0; i < 12; i++) wait(400);
    wait(2000);
    expect(screen.getByText('和棋')).toBeTruthy();
    expect(screen.getByText('沒人猜中')).toBeTruthy();
    press('回顧');
    expect(numbers()).toBe('1,2,2');
    pressIcon('從頭');
    expect(numbers()).toBe('0,0,0');
    expect(screen.getByText('0／13 步　開局')).toBeTruthy();

    pressIcon('選單');
    pressIcon('歷史對局');
    await act(async () => {
      fireEvent.press(screen.getByLabelText(/^輸，你是紅方，猜數・普通，今天/));
    });
  });

  it('should offer a rematch, count the record and tell it at the table', async () => {
    await openTable('猜數', ['normal', 'empty']);
    press('開始');
    does({ hide: 1 });
    wait(800);
    fireEvent.press(screen.getByTestId('touch'));
    expect(screen.getByText('選一個')).toBeTruthy();
    does({ guess: 2, at: 1 });
    wait(2000);
    expect(screen.getByText('你贏了！')).toBeTruthy();
    press('再來一局');
    expect(screen.queryByText('你贏了！')).toBeNull();
    expect(numbers()).toBe('0,0');
    pressIcon('選單');
    press('猜數');
    press('戰績');
    expect(screen.getByText('1 勝 0 敗 0 和')).toBeTruthy();
  });

  it('should let one choose the board of 跳棋, which counts as another game', async () => {
    await openTable('跳棋', ['normal', 'friend']);
    press('開始');
    const cells = () => screen.getAllByTestId(/^cell-/).length;
    expect(cells()).toBe(73);
    const { state, seats } = useBoardGames.getState().plays['three-checkers'];
    const game = findGame('three-checkers')!;
    const [player] = game.engine.playersToAct(state);
    expect(seats).toHaveLength(3);
    act(() => {
      const [action] = game.engine.legalActions(state, player);
      useBoardGames.getState().act(game.id, player, action);
    });
    pressIcon('選單');
    press('跳棋');
    expect(startButtons()).toEqual(['繼續', '新的一局']);

    press('更多');
    expect(screen.queryByTestId('record')).toBeNull(); // Not alone against computers
    const boards = screen.getAllByRole('radio');
    expect(boards.map(b => b.props.accessibilityLabel)).toEqual([
      '棋盤小，10 顆',
      '棋盤小，6 顆',
      '棋盤標準，10 顆',
      '棋盤大，10 顆',
    ]);
    expect(boards[0].props.accessibilityState).toEqual({ checked: true });
    fireEvent.press(screen.getByTestId('variant-standard'));
    press('完成');
    expect(startButtons()).toEqual(['新的一局', '繼續']);
    press('新的一局');
    press('重新開始');
    expect(cells()).toBe(121);
  });
});

describe('With other phones', () => {
  const online = (state: object) =>
    act(() => useOnlineStore.setState({ stage: 'playing', gameId: 'secrets', ...state }));
  const others = ['here', 'here', 'here'] as SeatState[];
  const game = () => useBoardGames.getState().apart!;

  async function sitDown(seats: Player[], state: object) {
    render(<App />);
    await act(async () => {});
    act(() => useBoardGames.getState().startApart('secrets', seats));
    online({
      seats: others,
      isHost: true,
      isOver: false,
      isCut: false,
      wantsAgain: false,
      ...state,
    });
  }
  afterEach(() => act(() => useOnlineStore.setState({ stage: 'lobby', gameId: null, seats: [] })));

  it('should offer another phone on both seats, and wait for it', async () => {
    await openTable('猜數', ['normal', 'normal']);
    for (const [index, side] of ['左邊', '右邊'].entries()) {
      fireEvent.press(screen.getByLabelText(`${side}：電腦普通`));
      fireEvent.press(screen.getAllByLabelText('別支手機')[0]);
      expect(useBoardGames.getState().others.secrets[index]).toBe('guest');
    }
    const open = jest.fn();
    const before = useOnlineStore.getState().open;
    act(() => useOnlineStore.setState({ open }));
    press('開始');
    expect(open).toHaveBeenCalledWith('secrets', ['you', 'guest', 'guest']);
    act(() => useOnlineStore.setState({ open: before }));
  });

  it('should be played where it runs, with a computer that waits like everybody', async () => {
    await sitDown(['guest', 'you', 'easy'], {});
    ['悔棋', '提示', '重來'].forEach(name => expect(screen.queryByLabelText(name)).toBeNull());
    does({ hide: 1 });
    act(() => void useBoardGames.getState().playFor(0, { hide: 3 }, 0));
    online({ seats: ['away', 'here', 'here'] });
    expect(screen.getByText('對手斷線，等對方回來')).toBeTruthy();
    wait(5000);
    expect(game().play.steps).toHaveLength(2);
    online({ seats: others });
    wait(5000);
    expect(game().play.steps).toHaveLength(3);
    expect(numbers()).toBe('-1,1,-1');
    expect(screen.getByText('對手在想…')).toBeTruthy();
    act(() => void useBoardGames.getState().playFor(0, { pass: true }, 3));
    expect(screen.getByText('輪到你')).toBeTruthy();
    expect(screen.getByText(/對手不猜/)).toBeTruthy();
  });

  it('should ask the phone that runs it, and show what it says', async () => {
    const askHost = jest.fn();
    await sitDown(['you', 'guest', 'guest'], { isHost: false });
    const { state } = game().play as { state: State };
    const seats: Player[] = ['guest', 'you', 'guest'];
    const follow = (now: State, isNew: boolean, steps = [] as Step[]) =>
      act(() =>
        useBoardGames
          .getState()
          .follow({ gameId: 'secrets', play: { seats, state: now, steps }, isNew, askHost })
      );
    follow(state, true);
    does({ hide: 2 });
    expect(askHost).toHaveBeenCalledWith({ hide: 2 }, 0);
    expect(screen.queryByTestId(JSON.stringify({ hide: 2 }))).toBeNull(); // Not twice
    const next = { ...state, numbers: [-1, 2, 0] };
    // Something that came with its secret left out
    follow(next, false, [{ player: 0, action: null, before: state }]);
    expect(numbers()).toBe('-1,2,0');
    expect(screen.getByText('對手在想…')).toBeTruthy();
    follow({ ...next, numbers: [-1, 2, -1], out: [false, true, false] }, false);
    expect(screen.getByText('你出局了')).toBeTruthy();
    expect(screen.queryByText('看完這局')).toBeNull();
  });

  it('should let the host decide what happens when somebody leaves', async () => {
    const [letComputerPlay, leave] = [jest.fn(), jest.fn()];
    await sitDown(['you', 'guest', 'guest'], { letComputerPlay, leave });
    online({ seats: ['here', 'open', 'here'] });
    press('讓電腦接手');
    expect(letComputerPlay).toHaveBeenCalledTimes(1);
    online({ isHost: false });
    expect(screen.queryByText('讓電腦接手')).toBeNull();
    expect(screen.getByText('對手一離開了')).toBeTruthy(); // And waits for the host

    online({ isHost: false, isOver: true });
    press('選單');
    expect(leave).toHaveBeenCalledTimes(1);
    expect(screen.getByText('加入')).toBeTruthy();
  });

  it('should ask for another game, which begins when everybody wants it', async () => {
    const again = jest.fn(() => online({ wantsAgain: true }));
    await sitDown(['you', 'guest'], { again, seats: ['here', 'here'] });
    does({ hide: 1 });
    act(() => void useBoardGames.getState().playFor(1, { hide: 2 }, 0));
    does({ guess: 2, at: 1 });
    wait(2000);
    expect(screen.getByText('你贏了！')).toBeTruthy();
    press('再來一局');
    expect(again).toHaveBeenCalledTimes(1);
    expect(screen.getByText('等對手…')).toBeTruthy();
    press('回顧');
    expect(screen.queryByLabelText('再玩')).toBeNull();
  });
});
