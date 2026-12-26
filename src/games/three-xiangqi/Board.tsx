/**
 * Board - Two halves of a board that face each other, or three that meet in the middle
 *
 * Points are close together on a phone, so a press counts for the nearest one.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  GestureResponderEvent,
  Image,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { COLORS } from '../../ui/theme';
import type { BoardProps } from '../types';
import { Disc } from './Disc';
import {
  EMPTY,
  GENERAL,
  XiangqiAction,
  XiangqiState,
  engine,
  findGeneral,
  kindOf,
  ownerOf,
  reachOf,
} from './engine';
import { getGeometry, toPoint } from './geometry';
import { Spot, nearestSpot, placePoints } from './place';
import {
  describeJoined,
  describeTouched,
  describeTurn,
  glyphOf,
  sideName,
  sidesInCheck,
} from './words';

const WOOD = require('../../../assets/game/board.jpg');
const FRAME = 7;
const PIECE_SHARE = 0.94;

export const Board: React.FC<BoardProps<XiangqiState, XiangqiAction>> = ({
  state,
  player,
  viewer,
  recent,
  suggestion,
  width,
  height,
  onAction,
  onHint,
}) => {
  const { sides, board } = state;
  // What was touched counts only for the position and the player it was touched by
  const [touch, setTouch] = useState<{ index: number; board: number[]; player: number } | null>(
    null
  );
  const touched = touch && touch.board === board && touch.player === player ? touch.index : null;
  const bottom = viewer ?? 0;
  const { layout, spacing, spots, ...drawn } = useMemo(
    () => placePoints(sides, bottom, width - FRAME * 2, height - FRAME * 2),
    [sides, bottom, width, height]
  );
  const size = Math.floor(spacing * PIECE_SHARE);
  const pieces = usePieceKeys(board);

  const isOwn = touched !== null && board[touched] !== EMPTY && ownerOf(board[touched]) === player;
  const reach = useMemo(() => {
    if (touched === null || player === null || board[touched] === EMPTY) return [];
    if (ownerOf(board[touched]) !== player) return reachOf(getGeometry(sides), board, touched);
    return engine
      .legalActions(state, player)
      .filter(({ from }) => from === touched)
      .map(({ to }) => to);
  }, [state, sides, board, player, touched]);

  useEffect(() => {
    if (player === null) onHint(describeJoined(state, bottom));
    else if (touched === null) onHint(describeTurn(state, player));
    else onHint(describeTouched(state, player, touched, reach));
  }, [state, player, bottom, touched, reach, onHint]);

  const threatened = useMemo(
    () => (state.result ? [] : sidesInCheck(state).map(side => findGeneral(board, side))),
    [state, board]
  );

  const press = (index: number) => {
    if (player === null) return;
    const cell = board[index];
    if (index === touched) setTouch(null);
    else if (isOwn && reach.includes(index)) onAction({ from: touched!, to: index });
    else setTouch(cell === EMPTY ? null : { index, board, player });
  };
  /** A finger that lands between points means the nearest one */
  const pressNear = (event: PressEvent | undefined, corner: Spot): boolean => {
    const { locationX, locationY } = event?.nativeEvent ?? {};
    if (typeof locationX !== 'number' || typeof locationY !== 'number') return false;
    press(nearestSpot(spots, corner.x + locationX, corner.y + locationY));
    return true;
  };
  // Always the same function for the points, which then only draw again when they change
  const latest = useRef<(index: number, event?: PressEvent) => void>(() => {});
  latest.current = (index, event) => {
    const { x, y } = spots[index];
    // A screen reader and a mouse press the point itself
    if (!pressNear(event, { x: x - spacing / 2, y: y - spacing / 2 })) press(index);
  };
  const pressPoint = useCallback(
    (index: number, event?: PressEvent) => latest.current(index, event),
    []
  );
  const markOf = (index: number): PointMark | null => {
    if (!reach.includes(index)) return null;
    if (board[index] === EMPTY) return isOwn ? 'move' : 'rivalMove';
    return isOwn ? 'take' : 'rivalTake';
  };

  return (
    <View style={styles.frame}>
      <View style={[styles.wood, drawn]}>
        <Image source={WOOD} fadeDuration={0} resizeMode="cover" style={styles.fill} />
        <Image source={layout.lines} fadeDuration={0} resizeMode="stretch" style={styles.fill} />
      </View>
      <View style={drawn}>
        <Pressable
          accessible={false}
          disabled={player === null}
          onPress={event => pressNear(event, { x: 0, y: 0 })}
          style={styles.fill}
        />

        <View pointerEvents="none" style={styles.fill}>
          {recent.map(({ player: mover, action }) => (
            <React.Fragment key={mover}>
              <View style={[circle(spots[action.from], size * 0.8), styles.lastFrom]} />
              <View
                testID={`last-${action.to}`}
                style={[circle(spots[action.to], size * 1.24), styles.lastTo]}
              />
            </React.Fragment>
          ))}
          {threatened.map(index => (
            <View
              key={index}
              testID={`check-${index}`}
              style={[circle(spots[index], size * 1.42), styles.threatened]}
            />
          ))}
          {touched !== null && isOwn && (
            <View testID="picked-up" style={[circle(spots[touched], size * 1.36), styles.picked]} />
          )}
          {pieces.map(({ key, index }) => (
            <MovingPiece
              key={key}
              cell={board[index]}
              size={size}
              x={spots[index].x - size / 2}
              y={spots[index].y - size / 2}
              isLifted={isOwn && index === touched}
              isWinner={state.result?.winner === ownerOf(board[index])}
            />
          ))}
        </View>

        {board.map((cell, index) => (
          <Point
            key={index}
            index={index}
            cell={cell}
            x={spots[index].x}
            y={spots[index].y}
            spacing={spacing}
            size={size}
            mark={markOf(index)}
            isSuggested={suggestion?.from === index || suggestion?.to === index}
            isLookedAt={index === touched && !isOwn}
            isDisabled={player === null}
            onPress={pressPoint}
          />
        ))}
      </View>
    </View>
  );
};

type PressEvent = Pick<GestureResponderEvent, 'nativeEvent'>;
type PointMark = 'move' | 'take' | 'rivalMove' | 'rivalTake';

const MARK_SIZES: Record<PointMark, number> = {
  move: 0.5,
  take: 1.2,
  rivalMove: 0.36,
  rivalTake: 1.2,
};

interface PointProps {
  index: number;
  cell: number;
  x: number;
  y: number;
  /** Across the place that can be pressed, and across a piece */
  spacing: number;
  size: number;
  mark: PointMark | null;
  isSuggested: boolean;
  isLookedAt: boolean;
  isDisabled: boolean;
  onPress: (index: number, event?: PressEvent) => void;
}

/** Where a piece can stand, with whatever marks it has */
const Point: React.FC<PointProps> = React.memo(
  ({ index, cell, x, y, spacing, size, mark, isSuggested, isLookedAt, isDisabled, onPress }) => (
    <Pressable
      testID={`cell-${index}`}
      accessibilityRole="button"
      accessibilityLabel={describePoint(index, cell, mark !== null)}
      disabled={isDisabled}
      onPress={event => onPress(index, event)}
      style={[styles.point, circle({ x, y }, spacing)]}
    >
      {isSuggested && <Mark id={`suggested-${index}`} size={size * 1.2} style={styles.suggested} />}
      {isLookedAt && <Corners size={size * 1.2} />}
      {mark && <Mark id={`target-${index}`} size={size * MARK_SIZES[mark]} style={styles[mark]} />}
    </Pressable>
  )
);
Point.displayName = 'Point';

/** A round thing with its middle on a spot */
const circle = ({ x, y }: Spot, diameter: number) => ({
  position: 'absolute' as const,
  left: x - diameter / 2,
  top: y - diameter / 2,
  width: diameter,
  height: diameter,
  borderRadius: diameter / 2,
});

/** Follow each piece from one position to the next, so that it can slide there */
function usePieceKeys(board: number[]): { key: number; index: number }[] {
  const known = useRef<{ board: number[]; keys: number[]; next: number }>({
    board: [],
    keys: [],
    next: 0,
  });
  const last = known.current;
  if (last.board !== board) {
    const keys = board.map((cell, index) =>
      cell !== EMPTY && last.board[index] === cell ? last.keys[index] : -1
    );
    const left = last.board.flatMap((cell, index) =>
      cell !== EMPTY && keys[index] < 0 ? [index] : []
    );
    let { next } = last;
    board.forEach((cell, index) => {
      if (cell === EMPTY || keys[index] >= 0) return;
      // Same piece somewhere else, or the same place after its side was taken over
      const at = left.findIndex(from => last.board[from] === cell && board[from] !== cell);
      const stayed = left.findIndex(from => from === index);
      const found = at >= 0 ? at : stayed;
      keys[index] = found >= 0 ? last.keys[left.splice(found, 1)[0]] : next++;
    });
    known.current = { board, keys, next };
  }
  const { keys } = known.current;
  return keys
    .flatMap((key, index) => (key >= 0 ? [{ key, index }] : []))
    .sort((a, b) => a.key - b.key);
}

interface MovingPieceProps {
  cell: number;
  size: number;
  x: number;
  y: number;
  isLifted: boolean;
  isWinner: boolean;
}

const MovingPiece: React.FC<MovingPieceProps> = React.memo(
  ({ cell, size, x, y, isLifted, isWinner }) => {
    const position = useRef(new Animated.ValueXY({ x, y })).current;
    const scale = useRef(new Animated.Value(1)).current;
    const drawn = useRef({ size, x, y });
    const [isMoving, setIsMoving] = useState(false);

    useEffect(() => {
      const from = drawn.current;
      drawn.current = { size, x, y };
      const distance = Math.hypot(x - from.x, y - from.y);
      if (distance === 0) return;
      if (from.size !== size) {
        position.setValue({ x, y });
        return;
      }
      setIsMoving(true);
      Animated.timing(position, {
        toValue: { x, y },
        duration: Math.min(180 + 30 * (distance / size), 360),
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }).start(() => setIsMoving(false));
    }, [position, size, x, y]);

    useEffect(() => {
      Animated.timing(scale, {
        toValue: isLifted ? 1.12 : 1,
        duration: 120,
        useNativeDriver: true,
      }).start();
    }, [scale, isLifted]);

    useEffect(() => {
      if (!isWinner) return;
      const scaleTo = (toValue: number) =>
        Animated.timing(scale, { toValue, duration: 160, useNativeDriver: true });
      const bounce = Animated.sequence([
        Animated.delay(420),
        Animated.loop(Animated.sequence([scaleTo(1.14), scaleTo(1)]), { iterations: 3 }),
      ]);
      bounce.start();
      return () => bounce.stop();
    }, [scale, isWinner]);

    return (
      <Animated.View
        style={[
          styles.piece,
          { zIndex: isMoving || isLifted ? 2 : 1 },
          { transform: [{ translateX: position.x }, { translateY: position.y }, { scale }] },
        ]}
      >
        <Disc cell={cell} size={size} />
      </Animated.View>
    );
  }
);
MovingPiece.displayName = 'MovingPiece';

const Mark: React.FC<{ id: string; size: number; style: object }> = ({ id, size, style }) => (
  <View
    testID={id}
    pointerEvents="none"
    style={[styles.mark, { width: size, height: size, borderRadius: size / 2 }, style]}
  />
);

/** Four corners around a piece that is only looked at */
const Corners: React.FC<{ size: number }> = ({ size }) => {
  const arm = Math.round(size * 0.24);
  return (
    <View
      testID="looked-at"
      pointerEvents="none"
      style={[styles.mark, { width: size, height: size }]}
    >
      {[styles.topLeft, styles.topRight, styles.bottomLeft, styles.bottomRight].map((corner, i) => (
        <View key={i} style={[styles.corner, { width: arm, height: arm }, corner]} />
      ))}
    </View>
  );
};

function describePoint(index: number, cell: number, isTarget: boolean): string {
  const { side, row, file } = toPoint(index);
  const where = `${sideName(side)}這邊第${row + 1}排第${file + 1}個`;
  if (cell === EMPTY) return `${where}，空位${isTarget ? '，走得到' : ''}`;
  const piece = `${sideName(ownerOf(cell))}${glyphOf(cell)}`;
  return `${where}，${piece}${isTarget && kindOf(cell) !== GENERAL ? '，吃得到' : ''}`;
}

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
    left: FRAME,
    top: FRAME,
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: COLORS.board,
  },
  fill: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' },
  piece: { position: 'absolute', left: 0, top: 0 },
  point: { alignItems: 'center', justifyContent: 'center' },
  mark: { position: 'absolute' },
  lastFrom: { backgroundColor: 'rgba(255, 246, 214, 0.6)' },
  lastTo: { backgroundColor: 'rgba(255, 246, 214, 0.95)' },
  threatened: { backgroundColor: 'rgba(210, 59, 46, 0.55)' },
  picked: { backgroundColor: COLORS.select },
  move: { backgroundColor: COLORS.move, borderWidth: 2, borderColor: COLORS.accentText },
  take: { borderWidth: 3, borderColor: COLORS.capture },
  suggested: { borderWidth: 3, borderColor: COLORS.suggest },
  rivalMove: { backgroundColor: COLORS.pieceFace, borderWidth: 2, borderColor: COLORS.inspect },
  rivalTake: { borderWidth: 2, borderStyle: 'dashed', borderColor: COLORS.inspect },
  corner: { position: 'absolute', borderColor: COLORS.inspect },
  topLeft: { top: 0, left: 0, borderTopWidth: 2, borderLeftWidth: 2 },
  topRight: { top: 0, right: 0, borderTopWidth: 2, borderRightWidth: 2 },
  bottomLeft: { bottom: 0, left: 0, borderBottomWidth: 2, borderLeftWidth: 2 },
  bottomRight: { bottom: 0, right: 0, borderBottomWidth: 2, borderRightWidth: 2 },
});
