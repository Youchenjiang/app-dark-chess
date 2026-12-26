/**
 * Taps whatever is on the screen at random, the way a child would, and expects the app to
 * survive: no crash, no lost pieces, and never a turn that belongs to someone who is out
 */

import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import App from '../../App';
import { useGameStore } from '../../src/store/gameStore';
import { Seat } from '../../src/store/seats';

const TAPS = 250;

function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it.each([
  [1, ['easy', 'easy']],
  [2, ['easy', 'easy']],
  [3, ['friend', 'easy']],
] as [number, Seat[]][])(
  'should survive random tapping (seed %i, others %j)',
  async (seed, others) => {
    const random = createRandom(seed);
    jest.spyOn(Math, 'random').mockImplementation(random);
    useGameStore.setState({
      others,
      match: null,
      history: [],
      error: null,
    });
    render(<App />);
    await act(async () => {});

    const pick = <T,>(list: T[]): T => list[Math.floor(random() * list.length)];
    let actions = 0;
    for (let i = 0; i < TAPS; i++) {
      const { match } = useGameStore.getState();
      const cells = screen.queryAllByTestId(/^cell-/);
      const targets = screen.queryAllByTestId(/^target-/);
      if (targets.length > 0 && random() < 0.7) {
        fireEvent.press(pick(targets));
      } else if (cells.length > 0 && random() < 0.93) {
        fireEvent.press(pick(cells));
      } else {
        fireEvent.press(pick(screen.getAllByRole(/button|radio/)));
      }
      if (random() < 0.5) act(() => jest.advanceTimersByTime(pick([50, 300, 900])));

      const after = useGameStore.getState().match;
      if (after !== match) actions++;
      if (after) {
        const pieces =
          after.board.filter(Boolean).length + Object.values(after.capturedByFaction).flat().length;
        if (pieces !== 32) throw new Error(`Found ${pieces} pieces after tap ${i}`);
        const side = after.playerFactionMap[after.currentPlayerIndex];
        if (after.status !== 'ended' && side !== null && !after.activeFactions.includes(side)) {
          throw new Error(`Turn went to a side that is out after tap ${i}`);
        }
      }
    }
    expect(actions).toBeGreaterThan(20);
  }
);
