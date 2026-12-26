import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import game from '../../../src/games/three-reversi';
import type { ReversiState } from '../../../src/games/three-reversi/engine';

const { Board, Rules, Emblem, engine } = game;
const start = engine.start(3, () => 0);
const first = engine.legalActions(start, 0)[0];
const next = engine.apply(start, 0, first);

const onAction = jest.fn();
const onHint = jest.fn();
type Props = Partial<React.ComponentProps<typeof Board>>;
const board = (props: Props) => (
  <Board
    state={start}
    player={0}
    recent={[]}
    suggestion={null}
    width={340}
    height={560}
    onAction={onAction}
    onHint={onHint}
    {...props}
  />
);

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
});
afterEach(() => jest.useRealTimers());

describe('three-colour Reversi board', () => {
  it('should mark every place to go and play where it is pressed', () => {
    render(board({}));
    const open = engine.legalActions(start, 0).map(a => a.cell);
    expect(screen.getAllByTestId(/^open-/)).toHaveLength(open.length);
    fireEvent.press(screen.getByTestId(`cell-${open[2]}`));
    expect(onAction).toHaveBeenCalledWith({ cell: open[2] });
  });

  it('should say why a cell cannot be used, and leave stones alone', () => {
    render(board({}));
    fireEvent.press(screen.getByTestId('cell-0'));
    expect(onHint).toHaveBeenLastCalledWith('要夾住別人的棋才能下');
    fireEvent.press(screen.getByTestId('cell-40'));
    expect(onHint).toHaveBeenLastCalledWith(null);
    expect(onAction).not.toHaveBeenCalled();
  });

  it.each([null, 1])('should do nothing for player %s while it is not their turn', player => {
    render(board({ player }));
    expect(screen.queryAllByTestId(/^open-/)).toHaveLength(0);
    fireEvent.press(screen.getByTestId(`cell-${first.cell}`));
    fireEvent.press(screen.getByTestId('cell-0'));
    expect(onAction).not.toHaveBeenCalled();
  });

  it('should turn the trapped stones, mark the last one, and turn them back on undo', () => {
    const view = render(board({}));
    view.rerender(board({ state: next, player: 1, recent: [{ player: 0, action: first }] }));
    act(() => void jest.advanceTimersByTime(500));
    expect(screen.getByTestId(`last-${first.cell}`)).toBeTruthy();
    const turned = next.last!.flipped[0];
    expect(screen.getByTestId(`cell-${turned}`).props.accessibilityLabel).toContain('黑棋');
    view.rerender(board({}));
    act(() => void jest.advanceTimersByTime(500));
    expect(screen.getByTestId(`cell-${turned}`).props.accessibilityLabel).not.toContain('黑棋');
    expect(screen.getByTestId(`cell-${first.cell}`).props.accessibilityLabel).toContain('可以下');
  });

  it('should show the suggestion', () => {
    render(board({ suggestion: first }));
    expect(screen.getByTestId(`suggested-${first.cell}`)).toBeTruthy();
  });

  it('should say who was passed over, and who comes back from nothing', () => {
    const skipped: ReversiState = { ...next, last: { ...next.last!, skipped: [1, 2] } };
    render(board({ state: skipped }));
    expect(onHint).toHaveBeenLastCalledWith('綠方、紅方沒地方下，跳過');
    const wiped = { ...next, stones: next.stones.map(side => (side === 1 ? 0 : side)) };
    render(board({ state: wiped, player: 1 }));
    expect(onHint).toHaveBeenLastCalledWith('綠方沒棋了，可放任何棋旁');
    onHint.mock.calls.forEach(([text]) => expect((text ?? '').length).toBeLessThanOrEqual(15));
  });

  it.each([
    [300, 330, 3],
    [340, 560, 2],
    [600, 800, 3],
  ])('should stay inside %i x %i with %i players', (width, height, count) => {
    render(board({ state: engine.start(count, () => 0), width, height }));
    const { width: used } = screen.toJSON() as unknown as { width?: number };
    expect(used).toBeUndefined(); // Sized by its cells and frame
    const [grid] = screen.getAllByTestId(/^cell-/);
    const cell = Object.assign({}, ...[grid.props.style].flat(3)).width as number;
    expect(cell * (count === 2 ? 8 : 9) + 16).toBeLessThanOrEqual(Math.min(width, height));
    expect(cell + 2 * grid.props.hitSlop || cell).toBeGreaterThanOrEqual(31);
  });

  it('should explain the rules with a picture first and the rest behind a press', () => {
    render(
      <>
        <Emblem size={56} />
        <Rules playerCount={3} />
      </>
    );
    expect(screen.queryByText('沒地方夾就跳過這一輪')).toBeNull();
    fireEvent.press(screen.getByText('勝負和細節'));
    expect(screen.getByText('沒地方夾就跳過這一輪')).toBeTruthy();
    render(<Rules playerCount={2} />);
  });
});
