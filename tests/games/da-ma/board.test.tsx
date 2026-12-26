import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import game from '../../../src/games/da-ma';
import { CARDS, DETAILS } from '../../../src/games/da-ma/cards';
import { Action, State } from '../../../src/games/da-ma/engine';
import { HOME, START } from '../../../src/games/da-ma/path';
import { checkGame, createRandom } from '../checkGame';
import { put } from './positions';

const { engine, Board, Emblem, Rules } = game;
const HIDDEN = { includeHiddenElements: true };
const waiting = [0, 0, 0, 0];
const move = (from: number, die: number): Action => ({ kind: 'move', from, die });

function show(state: State, props: Partial<React.ComponentProps<typeof Board>> = {}) {
  const onAction = jest.fn();
  const onHint = jest.fn();
  const element = (now: State, more = {}) => (
    <Board
      state={now}
      player={0}
      recent={[]}
      suggestion={null}
      width={340}
      height={600}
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
const press = (place: number) => fireEvent.press(screen.getByTestId(`cell-${place}`));
const marks = (name: string) =>
  screen.queryAllByTestId(new RegExp(`^${name}-`), HIDDEN).map(({ props }) => props.testID);

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('打馬', () => checkGame(game, { games: 12, mostTurns: 3000 }));

describe('board of 打馬', () => {
  it('should name every place with the horses on it', () => {
    show(put([[8, 8, 0, HOME], [8, 24, 0, 0], waiting]));
    expect(screen.getByLabelText('驛站，第8格，紅馬2匹，綠馬1匹')).toBeTruthy();
    expect(screen.getByLabelText('函谷關，綠馬1匹')).toBeTruthy();
    expect(screen.getByLabelText('終點，紅馬1匹')).toBeTruthy();
    expect(screen.getByLabelText('起點，紅馬1匹，綠馬2匹，黑馬4匹')).toBeTruthy();
    expect(screen.getByLabelText('第9格')).toBeTruthy();
  });

  it.each([
    [300, 330],
    [340, 600],
    [700, 1000],
    [900, 400],
  ])('should stay inside %i by %i', (width, height) => {
    show(put([waiting, waiting, waiting]), { width, height });
    const frame = StyleSheet.flatten(
      screen.toJSON()!.type ? (screen.toJSON() as any).props.style : {}
    );
    const inner = StyleSheet.flatten((screen.toJSON() as any).children[1].props.style);
    expect(inner.width + frame.padding * 2).toBeLessThanOrEqual(width);
    expect(inner.height + frame.padding * 2).toBeLessThanOrEqual(height);
  });

  it('should throw with one press', () => {
    const { onAction, onHint } = show(put([[5, 0, 0, 0], waiting, waiting]));
    press(5);
    expect(lastHint(onHint)).toBe('先擲骰子');
    fireEvent.press(screen.getByLabelText('擲骰子'));
    expect(onAction).toHaveBeenCalledWith({ kind: 'throw' });
  });

  it('should pick up a horse and send it to a yellow dot', () => {
    const state = put([[5, 10, 0, 0], [12, 0, 0, 0], waiting], { left: [2, 3, 3] });
    const { onAction, onHint } = show(state);
    expect(marks('target')).toEqual([]);
    expect(lastHint(onHint)).toBe('點一匹馬');
    press(10);
    expect(lastHint(onHint)).toBe('點黃點走過去');
    expect(marks('target')).toEqual(['target-12', 'target-13']);
    expect(screen.getByLabelText('第12格，綠馬1匹，撞得到')).toBeTruthy();
    press(5);
    expect(marks('target')).toEqual(['target-7', 'target-8']);
    press(5);
    expect(marks('target')).toEqual([]);
    press(12);
    expect(lastHint(onHint)).toBe('這是別人的馬');
    press(START);
    expect(marks('target')).toEqual(['target-2', 'target-3']);
    press(3);
    expect(onAction).toHaveBeenCalledWith(move(0, 3));
    press(30);
    expect(marks('target')).toEqual([]);
  });

  it('should say so when a horse is stuck', () => {
    const state = put([[10, 20, 0, 0], [11, 11, 0, 0], waiting], { left: [2] });
    const { onHint } = show(state);
    press(10);
    expect(lastHint(onHint)).toBe('這匹被擋住了');
  });

  it('should pick up the only horse that can move by itself, and use the smallest die home', () => {
    const state = put([[39, HOME, HOME, HOME], waiting, waiting], { left: [6, 5, 1] });
    const { onAction } = show(state);
    expect(marks('target')).toEqual(['target-40', `target-${HOME}`]);
    press(HOME);
    expect(onAction).toHaveBeenCalledWith(move(39, 5));
  });

  it('should keep the horse in hand after a move, while it can go on', () => {
    const state = put([[5, 10, 0, 0], waiting, waiting], { left: [2, 3] });
    const { update } = show(state);
    update(engine.apply(state, 0, move(5, 2)));
    expect(marks('target')).toEqual(['target-10']);
    act(() => jest.runAllTimers());
  });

  it('should do nothing while watching', () => {
    const state = put([[5, 10, 0, 0], waiting, waiting], { left: [2, 3] });
    const { onAction } = show(state, { player: null });
    press(5);
    press(7);
    expect(marks('target')).toEqual([]);
    expect(screen.queryByTestId('target-throw')).toBeNull();
    expect(onAction).not.toHaveBeenCalled();
  });

  it('should tell what the others did', () => {
    const state = put([[12, 0, 0, 0], [10, 0, 0, 0], waiting], { left: [2], turn: 1 });
    const after = engine.apply(state, 1, move(10, 2));
    const { onHint, update } = show(state, { player: null });
    update(after, { recent: [{ player: 1, action: move(10, 2) }] });
    expect(lastHint(onHint)).toBe('綠馬撞回紅馬');
    expect(marks('last-action')).toEqual(['last-action-12']);
    act(() => jest.runAllTimers());
    update(after, { recent: [{ player: 1, action: { kind: 'throw' } }] });
    expect(marks('last-action')).toEqual([]);
  });

  it('should mark a suggestion', () => {
    const state = put([[5, 10, 0, 0], waiting, waiting], { left: [2, 3] });
    const { update } = show(state, { suggestion: move(10, 3) });
    expect(marks('suggested')).toEqual(['suggested-10', 'suggested-13']);
    update(state, { suggestion: move(0, 2) });
    expect(marks('suggested')).toEqual(['suggested-0', 'suggested-2']);
    update(put([waiting, waiting, waiting]), { suggestion: { kind: 'throw' } });
    expect(screen.getByTestId('target-throw')).toBeTruthy();
  });

  it('should show the throw, and which dice are used', () => {
    const lastThrow = { player: 0, dice: [4, 4, 2], moment: 0 };
    const state = put([[5, 0, 0, 0], waiting, waiting], { lastThrow, left: [4, 2] });
    show(state);
    expect(screen.getByLabelText('紅方擲出 4、4、2')).toBeTruthy();
  });

  it('should explain special throws', () => {
    const thrown = (dice: number[], changes: Partial<State>, player: number | null = null) => {
      const lastThrow = { player: 1, dice, moment: 5 };
      const { onHint } = show(
        put([waiting, [1, 0, 0, 0], waiting], { lastThrow, count: 5, ...changes }),
        { player }
      );
      return lastHint(onHint);
    };
    expect(thrown([5, 5, 5], { left: [5, 5, 5] })).toBe('桃花重五！多擲一次');
    expect(thrown([5, 4, 5], { left: [] })).toBe('綠馬沒路可走');
    expect(thrown([5, 4, 5], { left: [5, 4, 5] })).toBeNull();
    expect(thrown([5, 4, 5], { left: [], count: 8, turn: 1 }, 1)).toBe('再擲一次');
    expect(thrown([5, 4, 5], { left: [], count: 8, lost: [2, 0, 0] }, 0)).toBe('你被撞回 2 匹馬');
    expect(thrown([5, 4, 5], { left: [], count: 8, turnsLeft: 7 }, 0)).toBe('再 3 輪就比誰走得遠');
    expect(thrown([5, 4, 5], { left: [5], count: 8, turnsLeft: 100 }, 0)).toBeNull();
  });

  it('should keep every line short enough in real games', () => {
    for (const count of [2, 3]) {
      const random = createRandom(count * 1e8);
      let state = engine.start(count, random);
      const { onHint, update } = show(state);
      for (let i = 0; i < 60 && engine.result(state) === null; i++) {
        const actions = engine.legalActions(state, state.turn);
        state = engine.apply(state, state.turn, actions[Math.floor(random() * actions.length)]);
        update(state, { player: i % 2 ? state.turn : null });
      }
      onHint.mock.calls.forEach(([text]) => expect([...(text ?? '')].length).toBeLessThan(16));
    }
  });
});

describe('words and pictures of 打馬', () => {
  it('should name what a move does', () => {
    const state = put([[5, 7, 39, 22], [6, 0, 0, 0], waiting], { left: [1, 2, 3, 4] });
    const text = (action: Action) => game.describeAction(state, 0, action);
    expect(text({ kind: 'throw' })).toEqual({ text: '擲骰子', sound: 'flip' });
    expect(text(move(5, 1))).toEqual({ text: '撞回綠馬', sound: 'capture' });
    expect(text(move(5, 2)).text).toBe('疊起來');
    expect(text(move(5, 3)).text).toBe('進驛站');
    expect(text(move(5, 4)).text).toBe('走 4 步');
    expect(text(move(39, 4)).text).toBe('到終點');
    expect(game.describePlayer(state, 1)).toEqual({ color: 'green', text: '到 0 匹' });
    expect(game.describePlayer(put([waiting, waiting]), 1).color).toBe('black');
  });

  it('should leaf through four rule cards', () => {
    render(<Rules playerCount={3} />);
    expect(CARDS).toHaveLength(4);
    CARDS.forEach(({ line, spoken }) => {
      expect(screen.getByText(line)).toBeTruthy();
      expect(screen.getByLabelText(spoken)).toBeTruthy();
      fireEvent.press(screen.getByLabelText('下一張'));
    });
    fireEvent.press(screen.getByLabelText('上一張'));
    expect(screen.getByText(CARDS[2].line)).toBeTruthy();
    const swipe = (from: number, to: number) => {
      const card = screen.getByTestId('rule-card');
      fireEvent(card, 'touchStart', { nativeEvent: { pageX: from } });
      fireEvent(card, 'touchEnd', { nativeEvent: { pageX: to } });
    };
    swipe(50, 200);
    expect(screen.getByText(CARDS[1].line)).toBeTruthy();
    swipe(200, 50);
    swipe(200, 190);
    expect(screen.getByText(CARDS[2].line)).toBeTruthy();
    fireEvent.press(screen.getByText('詳細'));
    DETAILS.forEach(detail => expect(screen.getByText(detail)).toBeTruthy());
    fireEvent.press(screen.getByText('看圖'));
    expect(screen.getByText(CARDS[2].line)).toBeTruthy();
  });

  it('should draw its emblem at any size', () => {
    render(<Emblem size={56} />);
    expect(StyleSheet.flatten((screen.toJSON() as any).props.style)).toMatchObject({
      width: 56,
      height: 56,
    });
  });
});
