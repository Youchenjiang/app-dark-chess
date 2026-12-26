/**
 * The board: pressing, marks, and pieces that stay themselves while they move
 */

import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import game from '../../../src/games/three-xiangqi';
import { Board } from '../../../src/games/three-xiangqi/Board';
import { XiangqiState, engine, toCell } from '../../../src/games/three-xiangqi/engine';
import { toIndex as at } from '../../../src/games/three-xiangqi/geometry';
import { nearestSpot, placePoints } from '../../../src/games/three-xiangqi/place';

jest.useFakeTimers();

const onAction = jest.fn();
const onHint = jest.fn();
const props = {
  player: 0 as number | null,
  viewer: 0,
  recent: [],
  suggestion: null,
  width: 340,
  height: 600,
  onAction,
  onHint,
};
const show = (state: XiangqiState, changes: Partial<React.ComponentProps<typeof Board>> = {}) =>
  render(<Board {...props} state={state} {...changes} />);
const press = (index: number, event?: object) =>
  fireEvent.press(screen.getByTestId(`cell-${index}`), event);
const targets = () => screen.queryAllByTestId(/^target-/).map(({ props: { testID } }) => testID);

beforeEach(() => jest.clearAllMocks());

describe('playing on the board', () => {
  const start = engine.start(3, Math.random);

  it('should show where a piece can go, and play it there', () => {
    show(start);
    press(at(0, 0, 1));
    expect(screen.getByTestId('picked-up')).toBeTruthy();
    expect(targets()).toEqual([`target-${at(0, 2, 0)}`, `target-${at(0, 2, 2)}`]);
    press(at(0, 2, 2));
    expect(onAction).toHaveBeenCalledWith({ from: at(0, 0, 1), to: at(0, 2, 2) });
  });

  it('should put a piece down again', () => {
    show(start);
    press(at(0, 0, 1));
    press(at(0, 0, 1));
    expect(targets()).toEqual([]);
    press(at(0, 0, 1));
    press(at(0, 1, 5));
    expect(targets()).toEqual([]);
    expect(onAction).not.toHaveBeenCalled();
  });

  it('should show the reach of another side without playing it', () => {
    show(start);
    press(at(1, 2, 1));
    expect(screen.getByTestId('looked-at')).toBeTruthy();
    expect(screen.queryByTestId('picked-up')).toBeNull();
    expect(targets().length).toBeGreaterThan(5);
    expect(onHint).toHaveBeenLastCalledWith('黑方的包，能吃圈起來的');
    press(at(1, 2, 2));
    expect(onAction).not.toHaveBeenCalled();
  });

  it('should count a press for the nearest point', () => {
    show(start);
    const { spots, spacing } = placePoints(3, 0, 326, 586);
    const horse = at(0, 0, 1);
    const chariot = at(0, 0, 0);
    // In the corner of the horse's place, but closer to the chariot
    const x = spots[chariot].x + 1 - (spots[horse].x - spacing / 2);
    const y = spots[chariot].y - (spots[horse].y - spacing / 2);
    press(horse, { nativeEvent: { locationX: x, locationY: y } });
    expect(targets()).toContain(`target-${at(0, 1, 0)}`);
  });

  it('should be still while somebody else plays', () => {
    show(start, { player: null });
    press(at(0, 0, 1));
    expect(targets()).toEqual([]);
    expect(onHint).toHaveBeenLastCalledWith(null);
  });

  it('should mark the last actions, the suggestion and a general in check', () => {
    const board = [...start.board];
    board[at(0, 0, 3)] = 0;
    board[at(0, 0, 4)] = toCell(0, 0, 0);
    board[at(0, 1, 0)] = toCell(1, 1, 4);
    board[at(0, 1, 4)] = 0;
    board[at(0, 2, 4)] = toCell(1, 1, 4);
    show(
      { ...start, board },
      {
        recent: [{ player: 1, action: { from: at(1, 0, 0), to: at(0, 2, 4) } }],
        suggestion: { from: at(0, 0, 1), to: at(0, 2, 2) },
      }
    );
    expect(screen.getByTestId(`last-${at(0, 2, 4)}`)).toBeTruthy();
    expect(screen.getByTestId(`check-${at(0, 0, 4)}`)).toBeTruthy();
    expect(screen.getByTestId(`suggested-${at(0, 0, 1)}`)).toBeTruthy();
    expect(onHint).toHaveBeenLastCalledWith('你被將軍了');
    press(at(0, 3, 0));
    expect(onHint).toHaveBeenLastCalledWith('要先擋住將軍');
  });

  it('should say whose pieces joined, also before the next turn', () => {
    const joined = { ...start, turn: 2, fallen: [{ side: 1, heir: 0 }] };
    show(joined, { player: null });
    expect(onHint).toHaveBeenLastCalledWith('黑方的棋歸你了');
    show(joined, { player: null, viewer: 2 });
    expect(onHint).toHaveBeenLastCalledWith(null);
  });

  it('should let friends play turn after turn on one phone', () => {
    let state = start;
    const view = show(state, { viewer: null });
    [
      [at(0, 0, 1), at(0, 2, 2)],
      [at(1, 3, 0), at(1, 4, 0)],
      [at(2, 2, 1), at(2, 2, 4)],
      [at(0, 3, 0), at(0, 4, 0)],
    ].forEach(([from, to]) => {
      press(from);
      press(to);
      const [action] = onAction.mock.lastCall;
      expect(action).toEqual({ from, to });
      state = engine.apply(state, state.turn, action);
      view.rerender(<Board {...props} viewer={null} state={state} player={state.turn} />);
      expect(targets()).toEqual([]);
      expect(screen.queryByTestId('picked-up')).toBeNull();
    });
  });

  it('should follow whole games without losing a piece', () => {
    const view = show(start);
    let state = start;
    let seed = 5;
    for (let turn = 0; turn < 120 && !state.result; turn++) {
      const actions = engine.legalActions(state, state.turn);
      seed = (seed * 1103515245 + 12345) % 2147483648;
      const action = actions[seed % actions.length];
      const player = state.turn;
      state = engine.apply(state, player, action);
      view.rerender(<Board {...props} state={state} player={null} recent={[{ player, action }]} />);
      act(() => {
        jest.advanceTimersByTime(400);
      });
    }
    // Every point says what stands on it
    state.board.forEach((cell, index) => {
      const label = screen.getByTestId(`cell-${index}`).props.accessibilityLabel;
      expect(label.includes('空位')).toBe(cell === 0);
    });
  });
});

describe('places on the screen', () => {
  it.each([
    [3, 300, 330],
    [3, 340, 480],
    [3, 340, 600],
    [3, 620, 800],
    [2, 300, 330],
    [2, 340, 600],
  ])('should fit %i sides into %i by %i', (sides, width, height) => {
    const placing = placePoints(sides, 0, width, height);
    expect(placing.width).toBeLessThanOrEqual(width);
    expect(placing.height).toBeLessThanOrEqual(height + 0.01);
    placing.spots.forEach(({ x, y }, index) => {
      const radius = placing.spacing / 2 - 1;
      expect(x).toBeGreaterThanOrEqual(radius);
      expect(x).toBeLessThanOrEqual(placing.width - radius);
      expect(y).toBeGreaterThanOrEqual(radius);
      expect(y).toBeLessThanOrEqual(placing.height - radius);
      expect(nearestSpot(placing.spots, x, y)).toBe(index);
    });
  });

  it('should turn the board towards whoever looks at it', () => {
    const first = placePoints(3, 0, 340, 600).spots;
    const second = placePoints(3, 1, 340, 600).spots;
    expect(second[at(1, 0, 0)]).toEqual(first[at(0, 0, 0)]);
    expect(second[at(2, 0, 0)]).toEqual(first[at(1, 0, 0)]);
    expect(second[at(0, 0, 0)]).toEqual(first[at(2, 0, 0)]);
  });
});

describe('words', () => {
  const start = engine.start(3, Math.random);

  it('should say what happened in at most five characters', () => {
    expect(game.describeAction(start, 0, { from: at(0, 0, 1), to: at(0, 2, 2) })).toEqual({
      text: '走傌',
      sound: 'move',
    });
    expect(game.describeAction(start, 0, { from: at(0, 2, 1), to: at(2, 0, 7) })).toEqual({
      text: '炮吃馬',
      sound: 'capture',
    });
  });

  it('should name a check, and whoever is out', () => {
    const board = new Array<number>(90).fill(0);
    board[at(0, 0, 3)] = toCell(0, 0, 0);
    board[at(1, 0, 3)] = toCell(1, 1, 0);
    board[at(0, 1, 8)] = toCell(0, 0, 4);
    const duel = { ...engine.start(2, Math.random), board };
    const check = { from: at(0, 1, 8), to: at(0, 1, 5) };
    expect(game.describeAction(duel, 0, check).text).toBe('俥將軍');
    board[at(1, 2, 3)] = toCell(1, 1, 6);
    const taking = { from: at(0, 1, 5), to: at(1, 2, 3) };
    const near = { ...duel, board: [...board] };
    near.board[at(0, 1, 8)] = 0;
    near.board[at(0, 1, 5)] = toCell(0, 0, 4);
    expect(game.describeAction(near, 0, taking).text).toBe('俥吃卒將軍');
    near.board[at(1, 1, 0)] = toCell(0, 0, 4);
    near.board[at(1, 0, 8)] = toCell(0, 0, 4);
    near.board[at(1, 2, 3)] = 0;
    near.board[at(0, 1, 5)] = 0;
    expect(game.describeAction(near, 0, { from: at(1, 1, 0), to: at(1, 1, 1) }).text).toBe(
      '黑方出局'
    );
  });

  it('should count the pieces left', () => {
    expect(game.describePlayer(start, 2)).toEqual({ color: 'green', text: '剩 16' });
    expect(game.describePlayer({ ...start, out: [false, true, false] }, 1).text).toBe('出局');
  });
});

describe('what a side took and lost', () => {
  it('should list both', () => {
    const start = engine.start(3, Math.random);
    const state = engine.apply(start, 0, { from: at(0, 2, 1), to: at(2, 0, 7) });
    const { PlayerDetail } = game;
    if (!PlayerDetail) throw new Error('Missing');
    const view = render(<PlayerDetail state={state} player={0} />);
    expect(screen.getByText('吃了 1')).toBeTruthy();
    expect(screen.getByText('被吃 0')).toBeTruthy();
    view.rerender(<PlayerDetail state={state} player={2} />);
    expect(screen.getByText('被吃 1')).toBeTruthy();
  });
});

describe('rules and menu picture', () => {
  it('should say first what is special with three sides', () => {
    render(<game.Rules playerCount={3} />);
    expect(screen.getByText('將死誰，誰的棋就歸你')).toBeTruthy();
    expect(screen.queryByText('帥將王不能隔空對望')).toBeNull();
    fireEvent.press(screen.getByText('走法和細節'));
    expect(screen.getByText('帥將王不能隔空對望')).toBeTruthy();
  });

  it('should leave that out for two', () => {
    render(<game.Rules playerCount={2} />);
    expect(screen.getByText('將死對手就贏')).toBeTruthy();
    expect(screen.queryByText('中線通往兩家')).toBeNull();
  });

  it('should draw three generals in the menu', () => {
    render(<game.Emblem size={56} />);
    expect(screen.getAllByText(/[帥將王]/)).toHaveLength(3);
  });
});
