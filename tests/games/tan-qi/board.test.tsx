import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import game from '../../../src/games/tan-qi';
import { Action, State, isLiningUp } from '../../../src/games/tan-qi/engine';
import { layoutFor } from '../../../src/games/tan-qi/layout';
import { Shot, Spot } from '../../../src/games/tan-qi/physics';
import { LINE_UPS } from '../../../src/games/tan-qi/places';

const { Board, Emblem, engine } = game;
const SIZE = { width: 340, height: 560 };
const start = engine.start(3, () => 0);
const ready = [0, 1, 2].reduce(
  (state, player) =>
    engine.apply(state, player, { places: LINE_UPS[0].map(([x, y]): Spot => [x, y]) }),
  start
);

const onAction = jest.fn();
const onHint = jest.fn();
type Props = Partial<React.ComponentProps<typeof Board>>;
const board = (props: Props) => (
  <Board
    state={ready}
    player={0}
    viewer={0}
    recent={[]}
    suggestion={null}
    {...SIZE}
    onAction={onAction}
    onHint={onHint}
    {...props}
  />
);

const finger = (name: string, id: string, [x, y]: Spot) =>
  fireEvent(screen.getByTestId(id), name, {
    nativeEvent: { locationX: x, locationY: y, pageX: x, pageY: y },
  });
/** Down on a place of the arena, and from there so far, in dp */
function drag(id: string, from: Spot, [dx, dy]: Spot, viewer = 0) {
  const [x, y] = layoutFor(SIZE.width, SIZE.height, 3, viewer).toScreen(from);
  finger('responderGrant', id, [x, y]);
  finger('responderMove', id, [x + dx, y + dy]);
  return () => finger('responderRelease', id, [x + dx, y + dy]);
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
});
afterEach(() => jest.useRealTimers());

describe('Putting pieces in place', () => {
  it('should move a piece, put it back where there is no room, and begin', () => {
    render(board({ state: start }));
    const isAt = () => screen.getByTestId('place-0').props.style;
    const before = isAt();
    const letGo = drag('line-up', [0, 800], [0, -400]);
    expect(onHint).toHaveBeenLastCalledWith('這裡放不下');
    letGo();
    expect(isAt()).toEqual(before);
    drag('line-up', [0, 800], [4, -30])();
    expect(isAt()).not.toEqual(before);
    drag('line-up', [0, -600], [0, 60])(); // Nobody there
    fireEvent.press(screen.getByText('開戰'));
    const { places } = onAction.mock.calls[0][0];
    expect(places.slice(1)).toEqual(LINE_UPS[0].slice(1));
    expect(engine.isAllowed!(start, 0, { places })).toBe(true);
  });

  it('should offer other ways, and take the one that is suggested', () => {
    render(board({ state: start, player: 1, viewer: 1 }));
    fireEvent.press(screen.getByText('換排法'));
    fireEvent.press(screen.getByText('開戰'));
    const [first] = onAction.mock.calls[0];
    expect(isLiningUp(first)).toBe(true);
    const suggestion = engine.legalActions(start, 1)[3];
    screen.rerender(board({ state: start, player: 1, viewer: 1, suggestion }));
    fireEvent.press(screen.getByText('開戰'));
    expect(onAction).toHaveBeenLastCalledWith(suggestion);
  });

  it('should wait for the others without buttons', () => {
    const placed = engine.apply(start, 1, engine.legalActions(start, 1)[2]);
    render(board({ state: placed, player: null, viewer: 1 }));
    expect(onHint).toHaveBeenLastCalledWith('等別人排好');
    expect(screen.queryByText('開戰')).toBeNull();
  });
});

describe('Shooting', () => {
  it('should shoot the way opposite to the pull, and say what the piece can do', () => {
    render(board({}));
    expect(onHint).toHaveBeenLastCalledWith('按住棋子往後拉');
    const letGo = drag('arena-board', [0, 800], [0, 60]);
    expect(screen.getByTestId('sling')).toBeTruthy();
    expect(onHint).toHaveBeenLastCalledWith('撞出別人，再彈一次');
    letGo();
    const shot: Shot = onAction.mock.calls[0][0];
    expect([shot.piece, shot.dx]).toEqual([0, 0]);
    expect(shot.dy).toBeLessThan(-80);
    expect(shot.dy).toBeGreaterThan(-130);
    expect(screen.queryByTestId('sling')).toBeNull();
  });

  it('should pull no further than a full pull, and turn with the viewer', () => {
    const state: State = { ...ready, turn: 1 };
    render(board({ state, player: 1, viewer: 1 }));
    drag('arena-board', state.spots[5]!, [0, 900], 1)();
    const shot = onAction.mock.calls[0][0];
    expect(shot.piece).toBe(5);
    expect(engine.isAllowed!(state, 1, shot)).toBe(true);
    expect(Math.hypot(shot.dx, shot.dy)).toBeGreaterThan(195);
  });

  it('should not shoot after a short pull, from an empty place, or with a rival’s piece', () => {
    render(board({}));
    const letGo = drag('arena-board', [0, 800], [2, 3]);
    expect(onHint).toHaveBeenLastCalledWith('往後拉，再放開');
    letGo();
    drag('arena-board', [0, 0], [0, 80])();
    drag('arena-board', ready.spots[5]!, [0, 80])();
    drag('arena-board', [0, 800], [0, 80]);
    finger('responderTerminate', 'arena-board', [0, 0]);
    finger('responderRelease', 'arena-board', [0, 0]);
    expect(onAction).not.toHaveBeenCalled();
  });

  it('should leave the pieces alone while it is not their turn', () => {
    render(board({ player: null }));
    drag('arena-board', [0, 800], [0, 80])();
    expect(onAction).not.toHaveBeenCalled();
  });

  it('should show a suggestion on the piece itself', () => {
    const suggestion: Action = { piece: 3, dx: 0, dy: -120 };
    render(board({ suggestion }));
    expect(screen.getByTestId('suggested-3')).toBeTruthy();
  });

  it.each([1, 3])('should show the shot of piece %s, and then where everybody is', piece => {
    render(board({}));
    const next = engine.apply(ready, 0, { piece, dx: -110, dy: -165 });
    screen.rerender(board({ state: next, player: null }));
    expect(screen.queryByTestId('piece-0')).toBeNull(); // On its way
    act(() => {
      jest.advanceTimersByTime(6000);
    });
    expect(screen.getByTestId('piece-0')).toBeTruthy();
    screen.rerender(board({})); // Undo is not shown again
    expect(screen.getByTestId('piece-0')).toBeTruthy();
  });
});

describe('How an action is told', () => {
  const alone = (places: Record<number, Spot>): State => ({
    ...ready,
    round: 2,
    count: 3,
    spots: ready.spots.map((_, piece) => places[piece] ?? null),
  });
  const tell = (places: Record<number, Spot>, shot: Shot) =>
    game.describeAction(alone(places), 0, shot);

  it('should say who fell', () => {
    const shot = { piece: 0, dx: 200, dy: 0 };
    expect(tell({ 0: [0, 0], 5: [800, 0], 6: [0, 500] }, shot)).toEqual({
      text: '撞出1顆',
      sound: 'capture',
    });
    expect(tell({ 0: [800, 0], 5: [0, 0] }, shot).text).toBe('自己掉了');
    expect(tell({ 0: [0, 0], 7: [500, 0] }, { ...shot, dx: 90 }).text).toBe('將撞一下');
    expect(tell({ 0: [0, 0], 7: [0, 500] }, { ...shot, dx: 90 }).text).toBe('將沒撞到');
  });

  it('should be heard when it hits, and take less time after a pull by hand', () => {
    const state = alone({ 0: [0, 0], 5: [800, 0], 6: [0, 500] });
    const shot = { piece: 0, dx: 200, dy: 0 };
    const [far, near] = [false, true].map(isByHand => game.showingOf!(state, 0, shot, isByHand));
    expect(near.ms).toBeLessThan(far.ms);
    expect(far.sounds.map(({ sound }) => sound)).toEqual(['move', 'capture']);
    expect(far.sounds.every(({ at }) => at > 400 && at < far.ms)).toBe(true);
  });
});

it('should draw its picture for the menu', () => {
  render(<Emblem size={56} />);
  expect(screen.getByTestId('emblem')).toBeTruthy();
});
