/**
 * Board - The star with everybody's pieces
 *
 * Holes are closer together than fingers are wide, so a press goes to the nearest piece or hole
 * that makes sense, and what it will do shows before the finger is lifted. Pieces can be pressed
 * and then sent somewhere, or dragged there.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  GestureResponderEvent,
  Image,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { COLORS, FACTION_INK } from '../../ui/theme';
import type { BoardProps } from '../types';
import { Point, findNearest, getDrawing } from './drawing';
import { Move, State, findPathOf, findStops, sideOf, starOf } from './engine';
import { Marble } from './Marble';
import { SIDE_COLORS, SIDE_NAMES } from './sides';
import type { PlayerCount, Star } from './star';

const WOOD = require('../../../assets/game/board.jpg');
const FRAME = 7;
const MAX_UNIT = 46;
/** Sizes in units: the distance between two neighbouring holes */
const PIECE = 0.9;
const HOLE = 0.4;
/** How far from a piece or hole a press may land */
const REACH = 1.1;
/** A finger this far from the picked up piece is dragging it */
const DRAG = 0.6;
const HOP_MS = 120;
const LONGEST_MOVE_MS = 360;
/** In the last rounds, say that the moves are running out */
const LAST_ROUNDS = 10;

export const Board: React.FC<BoardProps<State, Move>> = ({
  state,
  player,
  recent,
  suggestion,
  width,
  height,
  onAction,
  onHint,
}) => {
  const { playerCount, pieces, movesLeft } = state;
  const star = starOf(state);
  const { holes } = star;
  const drawing = getDrawing(star);
  const { places } = drawing;
  const unit = Math.max(
    1,
    Math.min((width - FRAME * 2) / drawing.width, (height - FRAME * 2) / drawing.height, MAX_UNIT)
  );

  // What is touched belongs to one position, so it is gone after a move or an undo. Kept outside
  // the drawing as well: a quick finger is down and up again before the next one is drawn.
  const [, redraw] = useState({});
  const lastTouch = useRef<Touch>({ ...NO_TOUCH, movesLeft });
  const getTouch = () =>
    player !== null && lastTouch.current.movesLeft === movesLeft ? lastTouch.current : NO_TOUCH;
  const change = (changes: Partial<Omit<Touch, 'movesLeft'>>) => {
    lastTouch.current = { ...getTouch(), note: null, ...changes, movesLeft };
    redraw({});
  };
  const { selected, aim, note } = getTouch();

  const stops = useMemo(() => stopsOf(state, selected), [state, selected]);
  const own = useMemo(
    () => pieces.flatMap((owner, hole) => (player !== null && owner === player ? [hole] : [])),
    [pieces, player]
  );

  const hint = player === null ? null : (note ?? describeTouch(state, player, selected));
  useEffect(() => onHint(hint), [hint, onHint]);

  const pickUp = (hole: number) => {
    if (findStops(state, hole).length > 0) change({ selected: hole, aim: null });
    else change({ selected: null, aim: null, note: '這顆現在不能走' });
  };
  const moveTo = (from: number, to: number) => {
    change({ selected: null, aim: null });
    onAction({ from, to });
  };

  /** Presses by screen readers arrive at the holes themselves */
  const pressHole = (hole: number) => {
    if (player === null) return;
    if (selected !== null && stops.includes(hole)) moveTo(selected, hole);
    else if (hole === selected || pieces[hole] === null) change({ selected: null, aim: null });
    else if (pieces[hole] === player) pickUp(hole);
    else change({ selected: null, aim: null, note: '這是別人的棋' });
  };

  /** Piece that was already picked up when the finger came down on it: lifting puts it back */
  const pressedAgain = useRef(false);
  const pointOf = ({ nativeEvent }: GestureResponderEvent): Point => ({
    x: nativeEvent.locationX / unit,
    y: nativeEvent.locationY / unit,
  });

  const handleGrant = (event: GestureResponderEvent) => {
    const point = pointOf(event);
    const held = getTouch().selected;
    const stop = findNearest(places, stopsOf(state, held), point, REACH);
    const piece = findNearest(places, own, point, REACH);
    pressedAgain.current = false;
    if (stop && (!piece || stop.away <= piece.away)) {
      change({ aim: stop.hole });
    } else if (piece) {
      pressedAgain.current = piece.hole === held;
      if (!pressedAgain.current) pickUp(piece.hole);
    } else {
      const all = holes.map(({ index }) => index);
      const other = findNearest(places, all, point, REACH / 2);
      const isOther = other !== null && pieces[other.hole] !== null;
      change({ selected: null, aim: null, note: isOther ? '這是別人的棋' : null });
    }
  };
  const handleMove = (event: GestureResponderEvent) => {
    const held = getTouch().selected;
    if (held === null) return;
    const point = pointOf(event);
    const isAtPiece = findNearest(places, [held], point, DRAG) !== null;
    const stop = isAtPiece ? null : findNearest(places, stopsOf(state, held), point, REACH);
    const next = stop?.hole ?? null;
    if (next === getTouch().aim) return;
    pressedAgain.current = false;
    change({ aim: next });
  };
  const handleRelease = () => {
    const now = getTouch();
    if (now.selected !== null && now.aim !== null) moveTo(now.selected, now.aim);
    else if (pressedAgain.current) change({ selected: null });
  };

  // Only a move that was just played is shown moving, not one brought back by undo or review
  const seenMovesLeft = useRef(movesLeft);
  const isNew = movesLeft === seenMovesLeft.current - 1;
  useEffect(() => {
    seenMovesLeft.current = movesLeft;
  }, [movesLeft]);
  const last = recent[0]?.action;
  const path = useMemo(
    () => (last && pieces[last.to] !== null ? findPathOf(state, last) : []),
    [last, state, pieces]
  );

  const at = (hole: number, size: number) => ({
    position: 'absolute' as const,
    left: (places[hole].x - size / 2) * unit,
    top: (places[hole].y - size / 2) * unit,
    width: size * unit,
    height: size * unit,
    borderRadius: (size / 2) * unit,
  });

  return (
    <View style={styles.frame}>
      <View style={styles.wood}>
        <Image source={WOOD} fadeDuration={0} resizeMode="cover" style={styles.woodPicture} />
      </View>
      <View style={{ width: drawing.width * unit, height: drawing.height * unit }}>
        {/* Pictures only: presses go to the layers above */}
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Ground star={star} playerCount={playerCount} unit={unit} />

          {recent.map(({ player: mover, action }) => (
            <React.Fragment key={mover}>
              <View style={[at(action.from, 0.8), styles.lastFrom]} />
              <View
                testID={`last-action-${action.to}`}
                style={[at(action.to, 1.08), styles.lastTo]}
              />
            </React.Fragment>
          ))}
          {(selected === null ? path.slice(1, -1) : []).map(hole => (
            <View
              key={`way-${hole}`}
              testID={`way-${hole}`}
              style={[at(hole, 0.5), styles.lastTo]}
            />
          ))}
          {selected !== null && (
            <View testID="picked-up" style={[at(selected, 1.2), styles.selected]} />
          )}

          {pieces.map((owner, hole) => {
            if (owner === null) return null;
            const isLast = hole === last?.to;
            const marble = <Marble color={SIDE_COLORS[playerCount][owner]} size={PIECE * unit} />;
            return (
              <View
                key={hole}
                style={[
                  at(hole, PIECE),
                  hole === selected && styles.lifted,
                  (isLast || hole === selected) && styles.onTop,
                ]}
              >
                {isLast ? (
                  <Travelling
                    key={movesLeft}
                    path={path.map(way => places[way])}
                    unit={unit}
                    animates={isNew}
                  >
                    {marble}
                  </Travelling>
                ) : (
                  marble
                )}
              </View>
            );
          })}

          {suggestion &&
            [suggestion.from, suggestion.to].map(hole => (
              <View
                key={`suggested-${hole}`}
                testID={`suggested-${hole}`}
                style={[at(hole, 1.2), styles.suggested]}
              />
            ))}
          {stops.map(hole => (
            <View
              key={`target-${hole}`}
              testID={`target-${hole}`}
              style={[at(hole, hole === aim ? 1.3 : 0.6), styles.target]}
            />
          ))}
        </View>

        {holes.map(({ index }) => (
          <Pressable
            key={index}
            testID={`cell-${index}`}
            accessibilityRole="button"
            accessibilityLabel={describeHole(state, index, stops.includes(index))}
            onPress={() => pressHole(index)}
            style={at(index, 1)}
          />
        ))}
        {player !== null && (
          <View
            testID="touch-surface"
            accessible={false}
            importantForAccessibility="no"
            style={StyleSheet.absoluteFill}
            onStartShouldSetResponder={() => true}
            onResponderGrant={handleGrant}
            onResponderMove={handleMove}
            onResponderRelease={handleRelease}
            onResponderTerminate={() => change({ aim: null })}
          />
        )}
      </View>
    </View>
  );
};

interface Touch {
  /** Position this belongs to */
  movesLeft: number;
  selected: number | null;
  /** Where the piece goes if the finger is lifted now */
  aim: number | null;
  note: string | null;
}
const NO_TOUCH = { selected: null, aim: null, note: null };

const stopsOf = (state: State, hole: number | null) =>
  hole === null ? [] : findStops(state, hole);

/** At most 15 characters */
function describeTouch(state: State, player: number, selected: number | null): string | null {
  const { playerCount, movesLeft } = state;
  if (selected !== null) {
    const isInGoal = sideOf(state, player).goalHoles.includes(selected);
    return isInGoal ? '到家了，只能在角裡動' : '點黃點走過去';
  }
  if (movesLeft <= LAST_ROUNDS * playerCount) return `再 ${movesLeft} 步就比誰走得遠`;
  const isFirstTurn = movesLeft > (starOf(state).movesPerPlayer - 1) * playerCount;
  return isFirstTurn ? '走到對面同色的角' : null;
}

function describeHole(state: State, hole: number, isTarget: boolean): string {
  const { holes, middle, sides } = starOf(state);
  const { y } = holes[hole];
  const { playerCount } = state;
  const row = holes.filter(other => other.y === y);
  const where = `第${y + middle * 2 + 1}排第${row.findIndex(other => other.index === hole) + 1}個`;
  const owner = state.pieces[hole];
  const content = owner === null ? '空位' : `${SIDE_NAMES[SIDE_COLORS[playerCount][owner]]}棋`;
  const goalOf = sides[playerCount].findIndex(side => side.goalHoles.includes(hole));
  const goal = goalOf < 0 ? '' : `，${SIDE_NAMES[SIDE_COLORS[playerCount][goalOf]]}方終點`;
  return `${where}，${content}${goal}${isTarget ? '，走得到' : ''}`;
}

/** Lines and holes, which never change during a game. Each goal has the colour of its player. */
const Ground = React.memo(function Ground({
  star,
  playerCount,
  unit,
}: {
  star: Star;
  playerCount: PlayerCount;
  unit: number;
}) {
  const { places, lines } = getDrawing(star);
  const thickness = Math.max(1, unit * 0.055);
  return (
    <>
      {lines.map(({ from, to, angle }, i) => {
        const length = Math.hypot(to.x - from.x, to.y - from.y) * unit;
        return (
          <View
            key={`line-${i}`}
            style={[
              styles.line,
              {
                width: length,
                height: thickness,
                left: ((from.x + to.x) / 2) * unit - length / 2,
                top: ((from.y + to.y) / 2) * unit - thickness / 2,
                transform: [{ rotate: `${angle}rad` }],
              },
            ]}
          />
        );
      })}
      {star.holes.map(({ index }) => {
        const goalOf = star.sides[playerCount].findIndex(side => side.goalHoles.includes(index));
        const size = (goalOf < 0 ? HOLE : 0.62) * unit;
        return (
          <View
            key={index}
            style={[
              styles.hole,
              {
                width: size,
                height: size,
                borderRadius: size / 2,
                left: places[index].x * unit - size / 2,
                top: places[index].y * unit - size / 2,
              },
              goalOf >= 0 && {
                borderWidth: unit * 0.12,
                borderColor: FACTION_INK[SIDE_COLORS[playerCount][goalOf]],
              },
            ]}
          />
        );
      })}
    </>
  );
});

interface TravellingProps {
  /** Middle of every hole it touched; it is already placed in the last one */
  path: Point[];
  unit: number;
  animates: boolean;
  children: React.ReactNode;
}

/** Takes a piece along the way it went, hop by hop */
const Travelling: React.FC<TravellingProps> = ({ path, unit, animates, children }) => {
  const hops = path.length - 1;
  const [progress] = useState(() => new Animated.Value(animates && hops > 0 ? 0 : 1));

  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: Math.min(LONGEST_MOVE_MS, HOP_MS * (hops + 1)),
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, hops]);

  if (hops < 1) return <>{children}</>;
  const end = path[hops];
  const inputRange = path.map((_, i) => i / hops);
  const along = (axis: 'x' | 'y') =>
    progress.interpolate({
      inputRange,
      outputRange: path.map(place => (place[axis] - end[axis]) * unit),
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
  line: { position: 'absolute', backgroundColor: COLORS.boardLine, opacity: 0.45 },
  hole: { position: 'absolute', backgroundColor: '#A9743F' },
  lastFrom: { backgroundColor: 'rgba(255, 246, 214, 0.6)' },
  lastTo: { backgroundColor: 'rgba(255, 246, 214, 0.95)' },
  selected: { backgroundColor: COLORS.select },
  lifted: { transform: [{ scale: 1.08 }] },
  onTop: { zIndex: 1 },
  /** Yellow like the ring of the picked up piece: green dots looked like small green pieces */
  target: {
    zIndex: 2,
    backgroundColor: COLORS.select,
    borderWidth: 2,
    borderColor: COLORS.accentText,
  },
  suggested: { zIndex: 2, borderWidth: 3, borderColor: COLORS.suggest },
});
