import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import game from '../../../src/games/tan-qi';
import { Action, State } from '../../../src/games/tan-qi/engine';
import { layoutFor, layoutOfOwnPart } from '../../../src/games/tan-qi/layout';
import { Shot, Spot } from '../../../src/games/tan-qi/physics';
import { CIRCLES, TEAMS } from '../../../src/games/tan-qi/places';

const { Board, Emblem, engine } = game;
const SIZE = { width: 340, height: 560 };
const start = engine.start(3, () => 0);
/** Everybody has 將, 騎, 象, 車 and 卒, in this order */
const ORDER = [9, 4, 1, 5, 3];
const TEAM = ORDER.map((circle, kind): [number, number] => [circle, kind]);
const ready = [0, 1, 2].reduce(
  (state, player) => engine.apply(state, player, { team: TEAM }),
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
function drag(from: Spot, [dx, dy]: Spot, viewer = 0) {
  const [x, y] = layoutFor(SIZE.width, SIZE.height, 3, viewer).toScreen(from);
  finger('responderGrant', 'arena-board', [x, y]);
  finger('responderMove', 'arena-board', [x + dx, y + dy]);
  return () => finger('responderRelease', 'arena-board', [x + dx, y + dy]);
}

/** Where a circle is while the team is chosen */
function circleAt(circle: number): Spot {
  const { height } = StyleSheet.flatten(screen.getByTestId('line-up').props.style);
  return layoutOfOwnPart(SIZE.width, height).toScreen(CIRCLES[circle]);
}
/** From one circle to another, or a tap on one */
function carry(from: number, to: number) {
  finger('responderGrant', 'line-up', circleAt(from));
  finger('responderMove', 'line-up', circleAt(to));
  finger('responderRelease', 'line-up', circleAt(to));
}
const tap = (circle: number) => carry(circle, circle);
const pressKind = (kind: number) => fireEvent.press(screen.getByTestId(`kind-${kind}`));
/** What is brought when one begins now, by circle */
function broughtNow() {
  fireEvent.press(screen.getByText('開戰'));
  const action = onAction.mock.calls[onAction.mock.calls.length - 1][0];
  expect(engine.isAllowed!(start, 0, action)).toBe(true);
  return Object.fromEntries(action.team);
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
});
afterEach(() => jest.useRealTimers());

describe('Choosing the pieces', () => {
  const OFFERED = Object.fromEntries(TEAMS[0]);
  // What was brought last is offered again, so every test begins with the first
  beforeEach(() => {
    const suggestion = engine.legalActions(start, 0)[0];
    render(board({ state: start, suggestion }));
    onHint.mockClear();
  });

  it('should begin at once with what is offered', () => {
    expect(broughtNow()).toEqual(OFFERED);
  });

  it('should swap the piece that was tapped for another kind, two of a kind at most', () => {
    tap(3); // 卒
    expect(onHint).toHaveBeenLastCalledWith('卒：個子小，不容易被撞到');
    pressKind(1);
    expect(onHint).toHaveBeenLastCalledWith('騎：衝得最快最遠');
    tap(9); // 將
    pressKind(1);
    expect(onHint).toHaveBeenLastCalledWith('騎最多帶 2 顆');
    pressKind(0); // What it is already
    pressKind(4);
    expect(onHint).toHaveBeenLastCalledWith('先點沙場上的棋子');
    expect(broughtNow()).toEqual({ ...OFFERED, 3: 1 });
  });

  it('should carry a piece to another circle, or change places with who stands there', () => {
    carry(9, 0);
    carry(1, 3);
    const { 9: general, 1: elephant, 3: soldier, ...others } = OFFERED;
    expect(broughtNow()).toEqual({ ...others, 0: general, 3: elephant, 1: soldier });
  });

  it('should move the piece that was tapped to the circle that is tapped next', () => {
    tap(9);
    tap(11);
    tap(6); // Nobody is chosen any more
    const { 9: general, ...others } = OFFERED;
    expect(broughtNow()).toEqual({ ...others, 11: general });
  });

  it('should leave a piece that is let go beside the circles', () => {
    finger('responderGrant', 'line-up', circleAt(9));
    finger('responderMove', 'line-up', [5, 5]);
    finger('responderRelease', 'line-up', [5, 5]);
    finger('responderGrant', 'line-up', circleAt(9));
    finger('responderMove', 'line-up', circleAt(0));
    finger('responderTerminate', 'line-up', circleAt(0));
    finger('responderRelease', 'line-up', circleAt(0));
    expect(broughtNow()).toEqual(OFFERED);
  });

  it('should offer other teams, and remember the one that was brought', () => {
    fireEvent.press(screen.getByText('換一組'));
    const brought = broughtNow();
    expect(brought).toEqual(Object.fromEntries(TEAMS[1]));
    screen.unmount();
    render(board({ state: start }));
    expect(broughtNow()).toEqual(brought);
  });

  it('should show the own pieces while the others choose, without buttons', () => {
    const placed = engine.apply(start, 1, engine.legalActions(start, 1)[2]);
    screen.rerender(board({ state: placed, player: null, viewer: 1 }));
    expect(onHint).toHaveBeenLastCalledWith('等別人排好');
    expect(screen.queryByText('開戰')).toBeNull();
    expect(screen.getAllByLabelText('象')).toHaveLength(2);
  });
});

describe('Shooting', () => {
  /** Where our 將 stands */
  const OWN = ready.spots[0]!;

  it('should shoot the way opposite to the pull, and say what the piece can do', () => {
    render(board({}));
    expect(onHint).toHaveBeenLastCalledWith('按住棋子往後拉');
    const letGo = drag(OWN, [0, 60]);
    expect(screen.getByTestId('aim')).toBeTruthy();
    expect(onHint).toHaveBeenLastCalledWith('撞出別人，再彈一次');
    letGo();
    const shot: Shot = onAction.mock.calls[0][0];
    expect([shot.piece, shot.dx]).toEqual([0, 0]);
    expect(shot.dy).toBeLessThan(-80);
    expect(shot.dy).toBeGreaterThan(-160);
    expect(screen.queryByTestId('aim')).toBeNull();
  });

  it('should pull no further than a full pull, and turn with the viewer', () => {
    const state: State = { ...ready, turn: 1 };
    render(board({ state, player: 1, viewer: 1 }));
    drag(state.spots[5]!, [0, 900], 1)();
    const shot = onAction.mock.calls[0][0];
    expect(shot.piece).toBe(5);
    expect(engine.isAllowed!(state, 1, shot)).toBe(true);
    expect(Math.hypot(shot.dx, shot.dy)).toBeGreaterThan(195);
  });

  it('should not shoot after a short pull, from an empty place, or with a rival’s piece', () => {
    render(board({}));
    const letGo = drag(OWN, [2, 3]);
    expect(onHint).toHaveBeenLastCalledWith('往後拉，再放開');
    letGo();
    drag([0, -300], [0, 80])();
    drag(ready.spots[5]!, [0, 80])();
    drag(OWN, [0, 80]);
    finger('responderTerminate', 'arena-board', [0, 0]);
    finger('responderRelease', 'arena-board', [0, 0]);
    expect(onAction).not.toHaveBeenCalled();
  });

  it('should leave the pieces alone while it is not their turn', () => {
    render(board({ player: null }));
    drag(OWN, [0, 80])();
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
    expect(tell({ 0: [0, 0], 7: [500, 0] }, { ...shot, dx: 130 }).text).toBe('將撞一下');
    expect(tell({ 0: [0, 0], 7: [0, 500] }, { ...shot, dx: 130 }).text).toBe('將沒撞到');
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
