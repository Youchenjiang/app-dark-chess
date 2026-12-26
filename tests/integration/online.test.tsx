/**
 * The screens for playing with another phone, over real connections. The other phone is played
 * by the test, through the same room functions.
 */

import React from 'react';
import net from 'net';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { BackHandler } from 'react-native';
import App from '../../App';
import { createArrangedMatch } from '../../src/core/BoardGenerator';
import { executeAction } from '../../src/core/GameEngine';
import { GAME_MODES } from '../../src/core/GameModes';
import { toPublicPositions, withPlainIds } from '../../src/core/PublicView';
import { Action, Match } from '../../src/core/types';
import { createNetwork } from '../../src/net/network';
import { HostedRoom, JoinedRoom, hostRoom, joinRoom } from '../../src/net/room';
import { NO_CHEAT, useGameStore } from '../../src/store/gameStore';
import { useOnlineStore } from '../../src/store/onlineStore';
import { gameToText } from '../../src/store/pastGames';

const network = createNetwork(net as never, async () => '127.0.0.1');
const game = () => useGameStore.getState();
const noWifiOnce = () =>
  jest
    .requireMock('expo-network')
    .getIpAddressAsync.mockImplementationOnce(() => Promise.resolve('0.0.0.0'));
const see = (text: string) => waitFor(() => expect(screen.getByText(text)).toBeTruthy());

let guest: JoinedRoom | null = null;
let host: HostedRoom | null = null;
const lost = jest.fn();

// What comes over the network changes the screen at any moment, not only inside `act`
const report = console.error;
jest.spyOn(console, 'error').mockImplementation((...all) => {
  if (!String(all[0]).includes('not wrapped in act')) report(...all);
});

beforeEach(() => {
  useGameStore.setState({
    others: ['guest', 'empty'],
    teamsUp: false,
    cheats: false,
    cheat: NO_CHEAT,
    sounds: true,
    vibrates: true,
    pace: 'normal',
    introducedModeIds: ['three-kingdoms', 'classic'],
    match: null,
    history: [],
    records: {},
    pastGames: [],
    error: null,
  });
});
afterEach(async () => {
  guest?.leave();
  host?.close();
  guest = host = null;
  act(() => useOnlineStore.getState().leave());
  shown?.unmount();
  await new Promise(resolve => setTimeout(resolve, 30));
});

let shown: ReturnType<typeof render> | null = null;
async function openApp() {
  shown = render(<App />);
  await act(async () => {});
}

async function openRoom() {
  await openApp();
  fireEvent.press(screen.getByText('暗棋'));
  fireEvent.press(screen.getByText('開始'));
}

/** The app opened a room and this comes in as the other phone */
async function comeIn() {
  await openRoom();
  await see('還沒來');
  // The first player is picked by chance; here it is always the person
  jest.spyOn(Math, 'random').mockReturnValue(0.1);
  guest = joinRoom({
    network,
    address: '127.0.0.1',
    onWelcome: () => {},
    onSeats: () => {},
    onMessage: () => {},
    onLost: lost,
    onEnd: lost,
  });
  await waitFor(() => expect(screen.getByTestId('cell-31')).toBeTruthy());
  (Math.random as jest.Mock).mockRestore();
}

const tap = (index: number) => fireEvent.press(screen.getByTestId(`cell-${index}`));
const flipHere = () => {
  if (game().match!.currentPlayerIndex !== 0) act(() => void game().playFor(1, FLIP_LAST));
  tap(0);
};
const FLIP_LAST: Action = { type: 'flip', pieceIndex: 31 };

describe('Opening a room', () => {
  it('should begin with the choice of a seat', async () => {
    useGameStore.setState({ others: ['easy', 'hard'] });
    await openApp();
    fireEvent.press(screen.getByText('暗棋'));
    fireEvent.press(screen.getByLabelText('左邊：電腦簡單'));
    fireEvent.press(screen.getByLabelText('別支手機'));
    expect(game().others).toEqual(['guest', 'hard']);
    // Anybody can sit beside them, on this phone or on a third one
    fireEvent.press(screen.getByLabelText('右邊：電腦困難'));
    fireEvent.press(screen.getAllByLabelText('別支手機')[0]);
    expect(game().others).toEqual(['guest', 'guest']);
    expect(screen.queryByText('更多')).toBeNull();
  });

  it('should show its number, and close it again', async () => {
    await openRoom();
    await see('還沒來');
    expect(screen.getByText('1')).toBeTruthy();
    expect(screen.getByText('127.0.0.1')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('取消'));
    expect(screen.getByLabelText('左邊：別支手機')).toBeTruthy();
    expect(useOnlineStore.getState().stage).toBe('lobby');
  });

  it('should say what is missing, and try again', async () => {
    noWifiOnce();
    await openRoom();
    await see('先連上 Wi-Fi');
    fireEvent.press(screen.getByText('再試一次'));
    await see('還沒來');
  });

  it('should start by itself, take turns, and leave out what is not for two phones', async () => {
    await comeIn();
    ['悔棋', '提示', '重來'].forEach(label => expect(screen.queryByLabelText(label)).toBeNull());
    flipHere();
    await see('對手在想…');
    const turn = game().match!.turnCount;
    tap(1);
    expect(game().match!.turnCount).toBe(turn);

    guest!.send({
      kind: 'action',
      game: 1,
      turn,
      action: { type: 'flip', pieceIndex: 2 },
    });
    await waitFor(() => expect(game().match!.turnCount).toBe(turn! + 1));
    expect(screen.queryByText('對手在想…')).toBeNull();
  });

  it('should ask before leaving, and keep the own game that was not finished', async () => {
    const own = createArrangedMatch(GAME_MODES.classic, { firstPlayer: 0, ownColor: null });
    useGameStore.setState({ match: own, seats: ['you', 'normal'] });
    await comeIn();
    fireEvent.press(screen.getByLabelText('選單'));
    fireEvent.press(screen.getByText('留下'));
    expect(screen.getByTestId('cell-0')).toBeTruthy();

    const listeners = (BackHandler as unknown as { mockPressBack?: () => void }).mockPressBack;
    if (listeners) act(() => listeners());
    else fireEvent.press(screen.getByLabelText('選單'));
    fireEvent.press(screen.getByText('離開'));
    await see('暗棋');
    expect(game().match).toBe(own);
    await waitFor(() => expect(lost).toHaveBeenCalledWith('closed'));
  });

  it('should let the computer go on for someone who left', async () => {
    await comeIn();
    guest!.leave();
    await waitFor(() => expect(screen.getAllByText('對手離開了')).toHaveLength(2));
    fireEvent.press(screen.getByText('讓電腦接手'));
    expect(screen.queryAllByText('對手離開了')).toHaveLength(0);
    expect(game().seats).toEqual(['you', 'normal']);
    flipHere();
    await see('電腦在想…');
    await waitFor(() => expect(game().match!.currentPlayerIndex).toBe(0), { timeout: 4000 });
  });
});

describe('Going into a room', () => {
  const positions: Match[] = [];
  const show = (isWhole: boolean, number = 1) => {
    const shown = toPublicPositions(isWhole ? positions : positions.slice(-2));
    const match = shown[shown.length - 1];
    host!.send(1, {
      game: number,
      isWhole,
      turn: match.turnCount ?? 0,
      phones: [0, 1],
      players: ['guest', 'you'],
      text: gameToText({ match, history: shown.slice(0, -1) }),
    });
  };
  const received: unknown[] = [];

  async function goIn() {
    received.length = 0;
    positions.splice(
      0,
      positions.length,
      withPlainIds(createArrangedMatch(GAME_MODES.classic, { firstPlayer: 1, ownColor: null }))
    );
    host = await hostRoom({
      network,
      seatCount: 2,
      about: { gameId: 'dark-chess', gameVersion: 1 },
      onSeats: () => {},
      onArrive: () => show(true),
      onMessage: (_, data) => received.push(data),
      onLeave: () => received.push('left'),
    });
    await openApp();
    fireEvent.press(screen.getByText('加入'));
    fireEvent.changeText(screen.getByLabelText('房號'), '127,0,0,1');
    fireEvent.press(screen.getByText('加入'));
    await waitFor(() => expect(screen.getByTestId('cell-31')).toBeTruthy());
  }

  it('should ask the other phone, and show what it says', async () => {
    await goIn();
    tap(5);
    tap(6); // Not twice while the answer is on its way
    await waitFor(() => expect(received).toHaveLength(1));
    const action: Action = { type: 'flip', pieceIndex: 5 };
    expect(received).toEqual([{ kind: 'action', game: 1, turn: 0, action }]);
    expect(game().match!.turnCount ?? 0).toBe(0);

    positions.push(executeAction(positions[0], action));
    show(false);
    await see('對手在想…');
    expect(game().match!.board[5]).toEqual(positions[1].board[5]);
    expect(game().history).toHaveLength(1);
  });

  it('should say when the connection is gone, and that the room is closed', async () => {
    await goIn();
    host!.close();
    await waitFor(() => expect(screen.getAllByText('對手離開了')).toHaveLength(2));
    expect(screen.queryByText('讓電腦接手')).toBeNull();
    fireEvent.press(screen.getByText('選單'));
    await see('暗棋');
  });

  it('should say in a few words why it did not work', async () => {
    await openApp();
    fireEvent.press(screen.getByText('加入'));
    fireEvent.press(screen.getByText('加入')); // Nothing typed, nothing tried
    expect(screen.getByText('手機都連同一個 Wi-Fi')).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('房號'), '1');
    fireEvent.press(screen.getByText('加入'));
    await see('找不到房間');

    noWifiOnce();
    fireEvent.press(screen.getByText('加入'));
    await see('先連上 Wi-Fi');
    fireEvent.press(screen.getByLabelText('選單'));
    expect(screen.getByText('暗棋')).toBeTruthy();
  });
});
