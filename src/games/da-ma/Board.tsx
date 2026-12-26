/**
 * Board - The road with everybody's horses, home in the middle, waiting horses and dice below
 *
 * Press the dice to throw, a horse to pick it up, and a yellow dot to send it there.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, FACTION_INK } from '../../ui/theme';
import type { BoardProps, SideColor } from '../types';
import { Die } from './Die';
import { Horse, Horses } from './Horse';
import {
  BOARD_ROWS,
  DICE_AREA,
  HOME_AREA,
  Point,
  START_WIDTH,
  TRAY_HEIGHT,
  centerOf,
  homeSpotOf,
  waitingSpotOf,
  wayOf,
} from './layout';
import { Action, HORSES, LastMove, State, findTarget } from './engine';
import { describeNews } from './news';
import { COLUMNS, HOME, LAST_PLACE, PASS, ROWS, START, STATIONS } from './path';
import { Road } from './Road';
import { SIDE_NAMES, sidesOf } from './sides';

const WOOD = require('../../../assets/game/board.jpg');
const FRAME = 7;
const MAX_UNIT = 78;
const HOP_MS = 90;
const LONGEST_MOVE_MS = 360;
const ROLL_MS = 360;
/** Sizes in squares */
const WAITING_HORSE = 0.74;
const HOME_HORSE = 0.42;
const DIE = 0.82;
const TARGET = 0.36;

/** Places where horses can stand, by how many players share the square */
const SHARES: Record<number, { size: number; spots: Point[] }> = {
  1: { size: 0.8, spots: [{ x: 0, y: 0 }] },
  2: {
    size: 0.56,
    spots: [
      { x: -0.2, y: -0.2 },
      { x: 0.2, y: 0.2 },
    ],
  },
  3: {
    size: 0.48,
    spots: [
      { x: -0.24, y: -0.22 },
      { x: 0.24, y: -0.22 },
      { x: 0, y: 0.24 },
    ],
  },
};

type Turn = Extract<Action, { kind: 'move' }>;

export const Board: React.FC<BoardProps<State, Action>> = ({
  state,
  player,
  recent,
  suggestion,
  width,
  height,
  onAction,
  onHint,
}) => {
  const { horses, left, lastThrow, lastMove, count } = state;
  const unit = Math.max(
    1,
    Math.min((width - FRAME * 2) / COLUMNS, (height - FRAME * 2) / BOARD_ROWS, MAX_UNIT)
  );
  const sides = sidesOf(horses.length);
  const mustThrow = player !== null && left.length === 0;

  const starts = useMemo(() => (player === null ? [] : findStarts(state, player)), [state, player]);
  // What is touched belongs to one position, so it is gone after a move or an undo
  const [touch, setTouch] = useState<Touch>({ count: -1, selected: null, note: null });
  const { selected, note } =
    touch.count === count ? touch : { selected: startWith(state, starts), note: null };
  const targets = useMemo(
    () => (player === null || selected === null ? [] : findTargets(state, player, selected)),
    [state, player, selected]
  );

  const hint = note ?? describeNews(state, player, selected !== null);
  useEffect(() => onHint(hint), [hint, onHint]);

  const select = (place: number | null, text: string | null = null) =>
    setTouch({ count, selected: place, note: text });
  const press = (place: number) => {
    if (player === null) return;
    const target = targets.find(({ to }) => to === place);
    if (target) onAction({ kind: 'move', from: selected!, die: target.die });
    else if (place === selected) select(null);
    else if (starts.includes(place)) select(place);
    else if (mustThrow) select(null, '先擲骰子');
    else if (place !== HOME && horses[player][place] > 0) select(null, '這匹被擋住了');
    else if (place !== HOME && place !== START && ownersAt(state, place).length > 0) {
      select(null, '這是別人的馬');
    } else select(null);
  };

  // Only what was just played is shown moving, not what an undo or a review brings back
  const seenCount = useRef(count);
  const isNew = count === seenCount.current + 1;
  useEffect(() => {
    seenCount.current = count;
  }, [count]);
  const freshMove = lastMove?.moment === count ? lastMove : null;

  const box = ({ x, y }: Point, size: number) => ({
    position: 'absolute' as const,
    left: (x - size / 2) * unit,
    top: (y - size / 2) * unit,
    width: size * unit,
    height: size * unit,
  });
  const round = (point: Point, size: number) => ({
    ...box(point, size),
    borderRadius: (size * unit) / 2,
  });

  /** Lets the horse that just moved, or was just sent back, travel to where it is drawn */
  const travel = (owner: number, place: number, end: Point) => {
    const way = freshMove && findWay(freshMove, horses.length, owner, place, end);
    if (!way) return undefined;
    const wrap = (horse: React.ReactElement) => (
      <Travelling
        key={count}
        way={way.points}
        delay={way.delay}
        end={end}
        unit={unit}
        animates={isNew}
      >
        {horse}
      </Travelling>
    );
    return wrap;
  };

  const marks = recent.flatMap(({ player: mover, action }) =>
    action.kind === 'move'
      ? [{ mover, from: action.from, to: Math.min(action.from + action.die, HOME) }]
      : []
  );
  const spotOf = (place: number, owner: number) =>
    place === START ? waitingSpotOf(owner, horses.length) : centerOf(place);
  const suggested = suggestion?.kind === 'move' && player !== null ? suggestion : null;

  return (
    <View style={styles.frame}>
      <View style={styles.wood}>
        <Image source={WOOD} fadeDuration={0} resizeMode="cover" style={styles.woodPicture} />
      </View>
      <View style={{ width: COLUMNS * unit, height: BOARD_ROWS * unit }}>
        {/* Pictures only: presses go to the layer above */}
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Road unit={unit} />

          {marks.map(({ mover, from, to }) => (
            <React.Fragment key={mover}>
              {from !== START && <View style={[round(centerOf(from), 0.5), styles.lastFrom]} />}
              {to !== HOME && (
                <View
                  testID={`last-action-${to}`}
                  style={[round(centerOf(to), 0.94), styles.lastTo]}
                />
              )}
            </React.Fragment>
          ))}
          {player !== null && selected !== null && (
            <View
              testID="picked-up"
              style={[round(spotOf(selected, player), 0.95), styles.selected]}
            />
          )}

          {sides.map((color, owner) => (
            <React.Fragment key={color}>
              {Array.from({ length: HORSES }, (_, i) => {
                const spot = homeSpotOf(owner, horses.length, i);
                const isHere = i < horses[owner][HOME];
                const wrap = i === horses[owner][HOME] - 1 ? travel(owner, HOME, spot) : undefined;
                const horse = <Horse color={color} size={HOME_HORSE * unit} />;
                return (
                  <React.Fragment key={i}>
                    <View
                      style={[
                        round(spot, HOME_HORSE * 0.86),
                        styles.slot,
                        { borderColor: FACTION_INK[color] },
                      ]}
                    />
                    {isHere && (
                      <View style={[box(spot, HOME_HORSE), styles.onTop]}>
                        {wrap ? wrap(horse) : horse}
                      </View>
                    )}
                  </React.Fragment>
                );
              })}
              {horses[owner][START] > 0 && (
                <View
                  style={[box(waitingSpotOf(owner, horses.length), WAITING_HORSE), styles.onTop]}
                >
                  <Horses
                    color={color}
                    size={WAITING_HORSE * unit}
                    count={horses[owner][START]}
                    wrapTop={travel(owner, START, waitingSpotOf(owner, horses.length))}
                  />
                </View>
              )}
            </React.Fragment>
          ))}

          {ROAD_PLACES.map(place => {
            const owners = ownersAt(state, place);
            const share = SHARES[owners.length];
            return owners.map((owner, i) => {
              const middle = centerOf(place);
              const spot = { x: middle.x + share.spots[i].x, y: middle.y + share.spots[i].y };
              const isMoving = freshMove?.to === place && freshMove.player === owner;
              return (
                <View
                  key={`${place}-${owner}`}
                  style={[box(spot, share.size), isMoving && styles.onTop]}
                >
                  <Horses
                    color={sides[owner]}
                    size={share.size * unit}
                    count={horses[owner][place]}
                    wrapTop={travel(owner, place, spot)}
                  />
                </View>
              );
            });
          })}

          {targets.map(({ to, isHit }) => (
            <View
              key={to}
              testID={`target-${to}`}
              style={[
                round(centerOf(to), isHit ? 0.96 : TARGET),
                isHit ? styles.capture : styles.target,
              ]}
            />
          ))}
          {suggested && player !== null && (
            <>
              <View
                testID={`suggested-${suggested.from}`}
                style={[round(spotOf(suggested.from, player), 0.95), styles.suggested]}
              />
              <View
                testID={`suggested-${suggestedEnd(suggested)}`}
                style={[round(centerOf(suggestedEnd(suggested)), 0.95), styles.suggested]}
              />
            </>
          )}
        </View>

        {ROAD_PLACES.map(place => (
          <Pressable
            key={place}
            testID={`cell-${place}`}
            accessibilityRole="button"
            accessibilityLabel={describePlace(state, place, targets)}
            onPress={() => press(place)}
            style={box(centerOf(place), 1)}
          />
        ))}
        <Pressable
          testID={`cell-${HOME}`}
          accessibilityRole="button"
          accessibilityLabel={describePlace(state, HOME, targets)}
          onPress={() => press(HOME)}
          style={{
            position: 'absolute',
            left: HOME_AREA.left * unit,
            top: HOME_AREA.top * unit,
            width: HOME_AREA.width * unit,
            height: HOME_AREA.height * unit,
          }}
        />
        <Pressable
          testID={`cell-${START}`}
          accessibilityRole="button"
          accessibilityLabel={describePlace(state, START, targets)}
          onPress={() => press(START)}
          style={{
            position: 'absolute',
            left: 0,
            top: ROWS * unit,
            width: START_WIDTH * unit,
            height: TRAY_HEIGHT * unit,
          }}
        />

        <View
          style={[
            styles.dice,
            {
              left: DICE_AREA.left * unit,
              top: ROWS * unit,
              width: DICE_AREA.width * unit,
              height: TRAY_HEIGHT * unit,
            },
          ]}
        >
          {mustThrow ? (
            <Pressable
              testID="target-throw"
              accessibilityRole="button"
              accessibilityLabel="擲骰子"
              onPress={() => onAction({ kind: 'throw' })}
              style={({ pressed }) => [
                styles.throw,
                {
                  height: unit * 1.1,
                  borderRadius: unit * 0.24,
                  backgroundColor: FACTION_INK[sides[player]],
                },
                suggestion?.kind === 'throw' && styles.suggested,
                pressed && styles.pressed,
              ]}
            >
              <Text
                allowFontScaling={false}
                style={[styles.throwText, { fontSize: unit * 0.46, lineHeight: unit * 0.62 }]}
              >
                擲骰子
              </Text>
            </Pressable>
          ) : (
            lastThrow && (
              <Dice
                key={lastThrow.moment}
                dice={lastThrow.dice}
                left={left}
                color={sides[lastThrow.player]}
                size={DIE * unit}
                animates={isNew && lastThrow.moment === count}
              />
            )
          )}
        </View>
      </View>
    </View>
  );
};

interface Touch {
  /** `State.count` this belongs to */
  count: number;
  selected: number | null;
  note: string | null;
}

interface Target {
  to: number;
  die: number;
  isHit: boolean;
}

const ROAD_PLACES = Array.from({ length: LAST_PLACE }, (_, i) => i + 1);

/** Places from which this player can move with the dice that are left */
function findStarts({ horses, left }: State, player: number): number[] {
  return [START, ...ROAD_PLACES].filter(from =>
    left.some(die => findTarget(horses, player, from, die) !== null)
  );
}

/** Picked up without a press: the only horse that can move, or the one that just did */
function startWith({ lastMove, count, turn }: State, starts: number[]): number | null {
  if (starts.length === 1) return starts[0];
  const isOwn = lastMove?.moment === count && lastMove.player === turn;
  return isOwn && starts.includes(lastMove.to) ? lastMove.to : null;
}

/** One for each place; the smallest die that gets there */
function findTargets(state: State, player: number, from: number): Target[] {
  const targets: Target[] = [];
  for (const die of [...state.left].sort((a, b) => a - b)) {
    const to = findTarget(state.horses, player, from, die);
    if (to === null || targets.some(target => target.to === to)) continue;
    const isOpen = to !== HOME && !STATIONS.includes(to);
    targets.push({ to, die, isHit: isOpen && ownersAt(state, to).some(o => o !== player) });
  }
  return targets;
}

const ownersAt = ({ horses }: State, place: number): number[] =>
  horses.flatMap((places, player) => (places[place] > 0 ? [player] : []));

const suggestedEnd = ({ from, die }: Turn) => Math.min(from + die, HOME);

/** Way of the horse drawn on top of `place`, if the latest move brought it there */
function findWay(
  { player, from, to, knocked }: LastMove,
  playerCount: number,
  owner: number,
  place: number,
  end: Point
): { points: Point[]; delay: number } | null {
  if (owner === player && place === to) {
    const points = wayOf(player, playerCount, from, to);
    // At home it goes on to its own row; elsewhere it may stand beside others
    return { points: to === HOME ? [...points, end] : [...points.slice(0, -1), end], delay: 0 };
  }
  if (owner === knocked && place === START) return { points: [centerOf(to), end], delay: HOP_MS };
  return null;
}

function describePlace(state: State, place: number, targets: Target[]): string {
  const names: Record<number, string> = { [START]: '起點', [HOME]: '終點', [PASS]: '函谷關' };
  const name = names[place] ?? (STATIONS.includes(place) ? `驛站，第${place}格` : `第${place}格`);
  const sides = sidesOf(state.horses.length);
  const horses = ownersAt(state, place)
    .map(owner => `，${SIDE_NAMES[sides[owner]]}馬${state.horses[owner][place]}匹`)
    .join('');
  const target = targets.find(({ to }) => to === place);
  return `${name}${horses}${target ? (target.isHit ? '，撞得到' : '，走得到') : ''}`;
}

interface DiceProps {
  dice: number[];
  left: number[];
  color: SideColor;
  size: number;
  animates: boolean;
}

/** The latest throw. Used dice fade. */
const Dice: React.FC<DiceProps> = ({ dice, left, color, size, animates }) => {
  const [progress] = useState(() => new Animated.Value(animates ? 0 : 1));
  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: ROLL_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [progress]);

  const unused = [...left];
  return (
    <View
      testID="dice"
      accessible
      accessibilityLabel={`${SIDE_NAMES[color]}方擲出 ${dice.join('、')}`}
      style={styles.row}
    >
      {dice.map((value, i) => {
        const index = unused.indexOf(value);
        if (index >= 0) unused.splice(index, 1);
        return (
          <Animated.View
            key={i}
            style={{
              transform: [
                {
                  translateY: progress.interpolate({
                    inputRange: [0, 0.6, 0.8, 1],
                    outputRange: [-size * (1.1 + i * 0.3), 0, -size * 0.14, 0],
                  }),
                },
                {
                  rotate: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [`${-300 + i * 70}deg`, '0deg'],
                  }),
                },
              ],
            }}
          >
            <Die value={value} size={size} ink={FACTION_INK[color]} isUsed={index < 0} />
          </Animated.View>
        );
      })}
    </View>
  );
};

interface TravellingProps {
  way: Point[];
  /** Where it is drawn, which is where the way ends */
  end: Point;
  delay: number;
  unit: number;
  animates: boolean;
  children: React.ReactElement;
}

/** Takes a horse along the road, square by square */
const Travelling: React.FC<TravellingProps> = ({ way, end, delay, unit, animates, children }) => {
  const hops = way.length - 1;
  const [progress] = useState(() => new Animated.Value(animates ? 0 : 1));

  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: 1,
      delay,
      duration: Math.min(LONGEST_MOVE_MS - delay, HOP_MS * (hops + 1)),
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, hops, delay]);

  const inputRange = way.map((_, i) => i / hops);
  const along = (axis: 'x' | 'y') =>
    progress.interpolate({
      inputRange,
      outputRange: way.map(point => (point[axis] - end[axis]) * unit),
    });
  return (
    <Animated.View style={{ transform: [{ translateX: along('x') }, { translateY: along('y') }] }}>
      {children}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  frame: {
    padding: FRAME,
    borderRadius: 12,
    backgroundColor: COLORS.boardFrame,
    elevation: 6,
    shadowColor: '#2B1808',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
  },
  wood: {
    position: 'absolute',
    top: FRAME - 2,
    bottom: FRAME - 2,
    left: FRAME - 2,
    right: FRAME - 2,
    borderRadius: 7,
    overflow: 'hidden',
    backgroundColor: COLORS.board,
  },
  woodPicture: { width: '100%', height: '100%' },
  slot: { borderWidth: 1.5, opacity: 0.45 },
  onTop: { zIndex: 1 },
  lastFrom: { backgroundColor: 'rgba(255, 246, 214, 0.6)' },
  lastTo: { backgroundColor: 'rgba(255, 246, 214, 0.95)' },
  selected: { backgroundColor: COLORS.select },
  target: {
    zIndex: 2,
    backgroundColor: COLORS.move,
    borderWidth: 2,
    borderColor: COLORS.accentText,
  },
  capture: { zIndex: 2, borderWidth: 3, borderColor: COLORS.capture },
  suggested: { zIndex: 2, borderWidth: 3, borderColor: COLORS.suggest },
  dice: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignSelf: 'stretch', justifyContent: 'space-evenly' },
  throw: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  throwText: {
    fontWeight: 'bold',
    textAlign: 'center',
    color: COLORS.accentText,
    includeFontPadding: false,
  },
  pressed: { opacity: 0.7 },
});
