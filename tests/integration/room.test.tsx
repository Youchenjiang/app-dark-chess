/**
 * What the screen of a game offers while somebody is missing
 */

import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useRoom } from '../../src/components/useRoom';
import type { SeatState } from '../../src/net/room';
import { useOnlineStore } from '../../src/store/onlineStore';

const Table = () =>
  useRoom({ players: ['you', 'guest', 'guest'], isApart: true, isEnded: false, onHome: () => {} })
    .dialog;
const setSeats = (seats: SeatState[]) => act(() => useOnlineStore.setState({ seats }));
const pass = (ms: number) => act(() => void jest.advanceTimersByTime(ms));

describe('A lost phone', () => {
  const letComputerPlay = jest.fn();
  const onlineState = useOnlineStore.getState();
  beforeEach(() => {
    jest.useFakeTimers();
    useOnlineStore.setState({
      stage: 'playing',
      isHost: true,
      seats: ['here', 'here', 'here'],
      letComputerPlay,
    });
    render(<Table />);
  });
  afterEach(() => {
    act(() => useOnlineStore.setState(onlineState, true));
    jest.useRealTimers();
  });

  it('should have time to come back before the computer is offered', () => {
    setSeats(['here', 'away', 'here']);
    pass(15_000);
    expect(screen.queryByText('對手一還沒回來')).toBeNull();
    setSeats(['here', 'here', 'here']);
    pass(60_000);
    expect(screen.queryByText('對手一還沒回來')).toBeNull();
  });

  it('should be asked about again and again, until the computer goes on for it', () => {
    setSeats(['here', 'away', 'here']);
    pass(20_000);
    fireEvent.press(screen.getByText('再等等'));
    expect(screen.queryByText('對手一還沒回來')).toBeNull();
    pass(20_000);
    expect(screen.getByText('對手一還沒回來')).toBeTruthy();
    fireEvent.press(screen.getByText('讓電腦接手'));
    expect(letComputerPlay).toHaveBeenCalled();
  });

  it('should leave the choice to the phone that opened the room', () => {
    act(() => useOnlineStore.setState({ isHost: false }));
    setSeats(['here', 'away', 'here']);
    pass(60_000);
    expect(screen.queryByText('對手一還沒回來')).toBeNull();
  });
});
