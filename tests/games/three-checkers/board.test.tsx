import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import game from '../../../src/games/three-checkers';
import { getDrawing } from '../../../src/games/three-checkers/drawing';
import { Move, State, findStops } from '../../../src/games/three-checkers/engine';
import { SIZES, getStar } from '../../../src/games/three-checkers/star';
import { checkGame, createRandom } from '../checkGame';

const { engine, Board, Emblem } = game;
const { holes: HOLES, sides: SIDES } = getStar('standard');
const PLACES = getDrawing(getStar('standard')).places;
const HIDDEN = { includeHiddenElements: true };
/** Wide enough for 20 dp between holes */
const UNIT = 20;
const SIZE = { width: 13 * UNIT + 14, height: 600 };

const at = (row: number, place: number) => HOLES.filter(hole => hole.y === row - 8)[place].index;
const only = (pieces: Record<number, number>, changes: Partial<State> = {}): State => ({
  playerCount: 3,
  size: 'standard',
  pieces: HOLES.map(({ index }) => pieces[index] ?? null),
  turn: 0,
  movesLeft: 200,
  ...changes,
});

function show(state: State, props: Partial<React.ComponentProps<typeof Board>> = {}) {
  const onAction = jest.fn();
  const onHint = jest.fn();
  const element = (now: State, more = {}) => (
    <Board
      state={now}
      player={0}
      recent={[]}
      suggestion={null}
      {...SIZE}
      onAction={onAction}
      onHint={onHint}
      {...props}
      {...more}
    />
  );
  const { rerender } = render(element(state));
  return { onAction, onHint, update: (now: State, more = {}) => rerender(element(now, more)) };
}

const lastHint = (onHint: jest.Mock) => onHint.mock.calls[onHint.mock.calls.length - 1][0];
const press = (hole: number) => fireEvent.press(screen.getByTestId(`cell-${hole}`));
const surface = () => screen.getByTestId('touch-surface', HIDDEN);
/** A finger somewhere on the board, a little off a hole, in units */
const finger = (hole: number, dx = 0, dy = 0) => ({
  nativeEvent: {
    locationX: (PLACES[hole].x + dx) * UNIT,
    locationY: (PLACES[hole].y + dy) * UNIT,
  },
});
const touch = (kind: 'Grant' | 'Move' | 'Release' | 'Terminate', event = {}) =>
  fireEvent(surface(), `responder${kind}`, event);
const isPickedUp = () => screen.queryByTestId('picked-up') !== null;

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('跳棋', () => checkGame(game, { games: 4, mostTurns: 450 }));

describe('board of 跳棋', () => {
  const start = engine.start(3, () => 0, 'standard');
  const middle = at(8, 4);

  it('should name every hole, with whose piece and whose goal it is', () => {
    show(start);
    expect(screen.getAllByRole('button')).toHaveLength(121);
    expect(screen.getByLabelText('第1排第1個，空位，紅方終點')).toBeTruthy();
    expect(screen.getByLabelText('第17排第1個，紅棋')).toBeTruthy();
    expect(screen.getByLabelText('第5排第1個，綠棋')).toBeTruthy();
    expect(screen.getByLabelText('第9排第5個，空位')).toBeTruthy();
  });

  it('should play a game from before there was a choice on the board it began on', () => {
    const old = { ...start };
    delete old.size;
    show(old);
    expect(screen.getAllByRole('button')).toHaveLength(121);
    expect(game.variantOf!(old)).toBe('standard');
    expect(engine.legalActions(old, 0)).toEqual(engine.legalActions(start, 0));
  });

  it('should colour a goal also where somebody else still stands in it', () => {
    show(engine.start(3, () => 0));
    expect(screen.getAllByRole('button')).toHaveLength(73);
    expect(screen.getByLabelText('第4排第4個，綠棋，紅方終點')).toBeTruthy();
    expect(screen.getByLabelText('第4排第5個，空位，紅方終點')).toBeTruthy();
    expect(screen.getByLabelText('第10排第4個，紅棋，黑方終點')).toBeTruthy();
  });

  it('should give two players red and black', () => {
    show(engine.start(2, () => 0, 'standard'));
    expect(screen.getByLabelText('第1排第1個，黑棋，紅方終點')).toBeTruthy();
  });

  it.each(SIZES)('should stay inside its space on every screen, on the %s board', board => {
    const start = engine.start(3, () => 0, board);
    [
      [300, 330],
      [340, 560],
      [620, 900],
      [900, 400],
    ].forEach(([width, height]) => {
      show(start, { width, height });
      const cells = screen.getAllByRole('button').map(cell => cell.props.style);
      const right = Math.max(...cells.map(s => s.left + s.width));
      const bottom = Math.max(...cells.map(s => s.top + s.height));
      expect(right + 14).toBeLessThanOrEqual(width + 0.01);
      expect(bottom + 14).toBeLessThanOrEqual(height + 0.01);
      screen.unmount();
    });
  });

  it('should pick a piece up, show where it can go, and send it there', () => {
    const { onAction, onHint } = show(start);
    expect(lastHint(onHint)).toBe('走到對面同色的角');
    const { from, to } = engine.legalActions(start, 0)[0];
    press(from);
    expect(isPickedUp()).toBe(true);
    expect(lastHint(onHint)).toBe('點黃點走過去');
    const targets = screen.getAllByTestId(/^target-/);
    expect(targets).toHaveLength(findStops(start, from).length);
    press(to);
    expect(onAction).toHaveBeenCalledWith({ from, to });
    expect(isPickedUp()).toBe(false);
  });

  it('should put a piece back by pressing it again or somewhere it cannot go', () => {
    const { onAction } = show(only({ [middle]: 0 }));
    press(middle);
    press(middle);
    expect(isPickedUp()).toBe(false);
    press(middle);
    press(at(0, 0));
    expect(isPickedUp()).toBe(false);
    expect(onAction).not.toHaveBeenCalled();
  });

  it('should say why a piece cannot be picked up', () => {
    const { onHint } = show(start);
    press(at(16, 0));
    expect(lastHint(onHint)).toBe('這顆現在不能走');
    press(at(4, 0));
    expect(lastHint(onHint)).toBe('這是別人的棋');
    expect(isPickedUp()).toBe(false);
  });

  it('should say that a piece in the goal stays there, and when moves run out', () => {
    const { onHint, update } = show(only({ [at(3, 1)]: 0 }));
    expect(lastHint(onHint)).toBeNull();
    press(at(3, 1));
    expect(lastHint(onHint)).toBe('到家了，只能在角裡動');
    update(only({ [at(3, 1)]: 0 }, { movesLeft: 30 }));
    expect(isPickedUp()).toBe(false); // What was picked up belongs to the old position
    expect(lastHint(onHint)).toBe('再 30 步就比誰走得遠');
  });

  it('should ignore presses while only watching', () => {
    const { onAction, onHint } = show(start, { player: null });
    press(at(13, 0));
    expect(isPickedUp()).toBe(false);
    expect(screen.queryByTestId('touch-surface', HIDDEN)).toBeNull();
    expect(onHint).toHaveBeenCalledWith(null);
    expect(onAction).not.toHaveBeenCalled();
  });

  it('should mark a suggestion and the latest moves, with the way of the last one', () => {
    const before = only({ [at(8, 0)]: 0, [at(8, 1)]: 1, [at(8, 3)]: 2 });
    const action = { from: at(8, 0), to: at(8, 4) };
    const suggestion: Move = { from: at(8, 1), to: at(7, 1) };
    const { update } = show(before);
    update(engine.apply(before, 0, action), { recent: [{ player: 0, action }], suggestion });
    act(() => jest.advanceTimersByTime(500));
    expect(screen.getByTestId(`last-action-${action.to}`)).toBeTruthy();
    expect(screen.getByTestId(`way-${at(8, 2)}`)).toBeTruthy();
    expect(screen.getAllByTestId(/^suggested-/)).toHaveLength(2);
  });

  describe('under a finger', () => {
    const target = at(8, 5);

    it('should take the nearest piece and the nearest hole', () => {
      const { onAction } = show(only({ [middle]: 0, [at(8, 0)]: 0 }));
      touch('Grant', finger(middle, -0.7, 0.6));
      touch('Release');
      expect(isPickedUp()).toBe(true);
      touch('Grant', finger(target, 0.4, -0.3));
      expect(onAction).not.toHaveBeenCalled(); // Only once the finger is lifted
      touch('Release');
      expect(onAction).toHaveBeenCalledWith({ from: middle, to: target });
    });

    it('should not lose a press that is over before the board is drawn again', () => {
      const { onAction } = show(only({ [middle]: 0 }));
      const { props } = surface();
      act(() => {
        props.onResponderGrant(finger(middle));
        props.onResponderRelease();
        props.onResponderGrant(finger(target));
        props.onResponderRelease();
        props.onResponderRelease();
      });
      expect(onAction).toHaveBeenCalledTimes(1);
      expect(onAction).toHaveBeenCalledWith({ from: middle, to: target });
    });

    it('should let the finger slide to another hole before it is lifted', () => {
      const { onAction } = show(only({ [middle]: 0 }));
      touch('Grant', finger(middle));
      touch('Release');
      touch('Grant', finger(target));
      touch('Move', finger(target));
      touch('Move', finger(at(7, 5)));
      touch('Release');
      expect(onAction).toHaveBeenCalledWith({ from: middle, to: at(7, 5) });
    });

    it('should let a piece be dragged, and dropped back', () => {
      const { onAction } = show(only({ [middle]: 0 }));
      touch('Grant', finger(middle));
      touch('Move', finger(target));
      touch('Move', finger(middle));
      touch('Release');
      expect(onAction).not.toHaveBeenCalled();
      expect(isPickedUp()).toBe(true);
      touch('Grant', finger(middle));
      touch('Move', finger(target));
      touch('Release');
      expect(onAction).toHaveBeenCalledWith({ from: middle, to: target });
    });

    it('should put the piece back when pressed again or far away', () => {
      const { onAction } = show(only({ [middle]: 0 }));
      touch('Grant', finger(middle));
      touch('Release');
      touch('Grant', finger(middle));
      touch('Release');
      expect(isPickedUp()).toBe(false);
      touch('Grant', finger(middle));
      touch('Release');
      touch('Grant', finger(at(0, 0)));
      touch('Move', finger(at(0, 0)));
      touch('Release');
      expect(isPickedUp()).toBe(false);
      expect(onAction).not.toHaveBeenCalled();
    });

    it('should do nothing when the touch is taken away', () => {
      const { onAction } = show(only({ [middle]: 0 }));
      touch('Grant', finger(middle));
      touch('Move', finger(target));
      touch('Terminate');
      touch('Release');
      expect(onAction).not.toHaveBeenCalled();
    });

    it('should say that a piece is not theirs', () => {
      const { onHint } = show(only({ [middle]: 1 }));
      touch('Grant', finger(middle));
      expect(lastHint(onHint)).toBe('這是別人的棋');
    });
  });

  it('should play whole games by pressing, on one phone', () => {
    const random = createRandom(4);
    let state = start;
    const { onAction, onHint, update } = show(state);
    for (let turn = 0; turn < 40; turn++) {
      const options = { random, isPastDeadline: () => false, recent: [] };
      const player = state.turn;
      const move = game.chooseAction(state, player, 'normal', options);
      press(move.from);
      press(move.to);
      expect(onAction).toHaveBeenLastCalledWith(move);
      state = engine.apply(state, player, move);
      update(state, { player: state.turn, recent: [{ player, action: move }] });
    }
    onHint.mock.calls.forEach(([hint]) => expect([...(hint ?? '')].length).toBeLessThan(16));
  });
});

describe('words and pictures of 跳棋', () => {
  it('should describe a player by the pieces that are home', () => {
    const state = only({ [SIDES[3][1].goalTip]: 1 });
    expect(game.describePlayer(state, 1)).toEqual({ color: 'green', text: '到家 1' });
  });

  it('should describe steps, jumps and coming home', () => {
    const state = only({ [at(8, 0)]: 0, [at(8, 1)]: 1, [at(8, 3)]: 2, [at(4, 4)]: 0 });
    const say = (from: number, to: number) => game.describeAction(state, 0, { from, to }).text;
    expect(say(at(8, 0), at(7, 1))).toBe('走一步');
    expect(say(at(8, 0), at(8, 2))).toBe('跳一下');
    expect(say(at(8, 0), at(8, 4))).toBe('連跳 2');
    expect(say(at(4, 4), at(3, 0))).toBe('一顆到家');
  });

  it('should tell how a full corner counts where somebody else may stand in it', () => {
    const about = (count: number, board?: string) =>
      game.rules(count, board).details.filter(line => /不肯走/.test(line)).length;
    expect([about(3), about(3, 'six'), about(3, 'standard'), about(3, 'large')]).toEqual([
      1, 0, 0, 0,
    ]);
    SIZES.forEach(board => expect(about(2, board)).toBe(1));
  });

  it('should tell how many pieces have to get home', () => {
    const line = (board?: string) => game.rules(3, board).cards[2].line;
    expect(line()).toBe('十顆先全到對面就贏');
    expect(line('six')).toBe('六顆先全到對面就贏');
    expect(game.rules(3, 'large').details).toContain('每人 150 步後比到家棋數');
  });

  it('should draw its emblem inside the given size', () => {
    render(<Emblem size={56} />);
    const { width, height } = StyleSheet.flatten(screen.getByTestId('emblem').props.style);
    expect([width, height]).toEqual([56, 56]);
  });
});
