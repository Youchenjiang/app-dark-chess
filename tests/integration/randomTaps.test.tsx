/**
 * Taps whatever is on the screen at random, the way a child would, and expects the app to
 * survive: no crash, no lost pieces, and never a turn that belongs to someone who is out
 */

import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import App from '../../App';
import { BOARD_GAMES, findGame } from '../../src/games';
import { useBoardGames } from '../../src/store/boardGames';
import { useGameStore } from '../../src/store/gameStore';
import { Seat } from '../../src/store/seats';
import { createRandom } from '../games/checkGame';

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

function checkDarkChess(tap: number) {
  const { match } = useGameStore.getState();
  if (!match) return;
  const { board, capturedByFaction, playerFactionMap, currentPlayerIndex } = match;
  const pieces = board.filter(Boolean).length + Object.values(capturedByFaction).flat().length;
  if (pieces !== 32) throw new Error(`Found ${pieces} pieces after tap ${tap}`);
  const side = playerFactionMap[currentPlayerIndex];
  if (match.status !== 'ended' && side !== null && !match.activeFactions.includes(side)) {
    throw new Error(`Turn went to a side that is out after tap ${tap}`);
  }
}

function checkBoardGames(tap: number) {
  for (const { gameId, state } of Object.values(useBoardGames.getState().plays)) {
    const { engine } = findGame(gameId)!;
    if (engine.playersToAct(state).some(player => engine.isOut(state, player))) {
      throw new Error(`Turn went to a player who is out after tap ${tap}`);
    }
  }
}

it.each<[string, number, Seat[], number]>([
  ['暗棋', 1, ['easy', 'easy'], 250],
  ['暗棋', 2, ['easy', 'easy'], 250],
  ['暗棋', 3, ['friend', 'easy'], 250],
  ...BOARD_GAMES.map(({ name }): [string, number, Seat[], number] => [
    name,
    4,
    ['friend', 'easy'],
    120,
  ]),
])(
  'should survive random tapping on %s (seed %i, others %j)',
  async (name, seed, others, taps) => {
    const random = createRandom(seed);
    jest.spyOn(Math, 'random').mockImplementation(random);
    useGameStore.setState({ others, match: null, history: [], error: null });
    render(<App />);
    await act(async () => {});
    act(() =>
      useBoardGames.setState({
        plays: {},
        others: Object.fromEntries(BOARD_GAMES.map(({ id }) => [id, others])),
      })
    );

    const pick = <T,>(list: T[]): T => list[Math.floor(random() * list.length)];
    let actions = 0;
    for (let i = 0; i < taps; i++) {
      const { match } = useGameStore.getState();
      const { plays } = useBoardGames.getState();
      const cells = screen.queryAllByTestId(/^cell-/);
      const targets = screen.queryAllByTestId(/^target-/);
      if (targets.length > 0 && random() < 0.7) {
        // The mark itself, or the place it is on
        const target = pick(targets);
        const cell = screen.queryByTestId(target.props.testID.replace('target', 'cell'));
        fireEvent.press(cell ?? target);
      } else if (cells.length > 0 && random() < 0.93) {
        fireEvent.press(pick(cells));
      } else if (screen.queryByLabelText('歷史對局') && screen.queryByText(name)) {
        fireEvent.press(screen.getByText(name));
      } else {
        fireEvent.press(pick(screen.getAllByRole(/button|radio/)));
      }
      if (random() < 0.5) act(() => jest.advanceTimersByTime(pick([50, 300, 900])));

      const isNew =
        useGameStore.getState().match !== match || useBoardGames.getState().plays !== plays;
      if (isNew) actions++;
      checkDarkChess(i);
      checkBoardGames(i);
    }
    // Aimless taps get far in dark chess, less far where a piece has to be sent somewhere
    expect(actions).toBeGreaterThan(name === '暗棋' ? 20 : 1);
  },
  30000
); // Slow while other tests keep the computer busy
