/**
 * Board - Stones inside the cells of a wooden board, with a dot wherever one can be placed
 */

import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Animated, Image, Pressable, StyleSheet, View } from 'react-native';
import { COLORS } from '../../ui/theme';
import type { BoardProps } from '../types';
import { EMPTY, ReversiAction, ReversiState, engine, getGrid } from './engine';
import { SIDE_COLORS, SIDE_NAMES } from './sides';
import { Stone } from './Stone';

const WOOD = require('../../../assets/game/board.jpg');
/** Narrow, because every bit of width makes the cells easier to hit */
const FRAME = 8;
const MAX_CELL = 72;
/** Cells smaller than this take presses from a little way around them */
const TAP_SIZE = 44;

const TURN_MS = 240;
/** Stones further from the new one turn later, like a wave */
const WAVE_MS = 30;
const MAX_WAVE_MS = 120;

export const Board: React.FC<BoardProps<ReversiState, ReversiAction>> = ({
  state,
  player,
  recent,
  suggestion,
  width,
  height,
  onAction,
  onHint,
}) => {
  const { stones, last, turn, playerCount } = state;
  const { size } = getGrid(playerCount);
  const cellSize = Math.max(
    1,
    Math.floor(Math.min((Math.min(width, height) - FRAME * 2) / size, MAX_CELL))
  );
  const reach = Math.max(0, Math.ceil((TAP_SIZE - cellSize) / 2));

  const isPlaying = player !== null && player === turn;
  const open = useMemo(
    () => new Set(isPlaying ? engine.legalActions(state, player).map(a => a.cell) : []),
    [state, player, isPlaying]
  );
  const marked = new Set(recent.map(({ action }) => action.cell));

  // What is easy to miss: somebody was passed over, or comes back from nothing
  const notice =
    turn !== null && !stones.includes(turn)
      ? `${sideName(turn)}沒棋了，可放任何棋旁`
      : last && last.skipped.length > 0
        ? `${last.skipped.map(sideName).join('、')}沒地方下，跳過`
        : null;
  useEffect(() => onHint(notice), [onHint, notice, state]);

  const press = (cell: number) => {
    if (open.has(cell)) onAction({ cell });
    else onHint(stones[cell] === EMPTY ? '要夾住別人的棋才能下' : notice);
  };

  const spot = (cell: number) => ({
    left: (cell % size) * cellSize,
    top: Math.floor(cell / size) * cellSize,
    width: cellSize,
    height: cellSize,
  });
  const dot = (part: number) => {
    const across = Math.round(cellSize * part);
    return { width: across, height: across, borderRadius: across / 2 };
  };
  const waveOf = (cell: number) =>
    last === null
      ? 0
      : Math.min(
          MAX_WAVE_MS,
          (Math.max(
            Math.abs((cell % size) - (last.cell % size)),
            Math.abs(Math.floor(cell / size) - Math.floor(last.cell / size))
          ) -
            1) *
            WAVE_MS
        );

  return (
    <View style={styles.frame}>
      <View style={styles.wood}>
        <Image source={WOOD} fadeDuration={0} resizeMode="cover" style={styles.woodPicture} />
      </View>
      <View style={{ width: size * cellSize, height: size * cellSize }}>
        {Array.from({ length: size + 1 }, (_, i) => (
          <React.Fragment key={i}>
            <View style={[styles.line, { left: 0, right: 0, height: 1, top: i * cellSize }]} />
            <View style={[styles.line, { top: 0, bottom: 0, width: 1, left: i * cellSize }]} />
          </React.Fragment>
        ))}

        {stones.map((side, cell) => {
          const isOpen = open.has(cell);
          return (
            <Pressable
              key={cell}
              testID={`cell-${cell}`}
              accessibilityRole="button"
              accessibilityLabel={describeCell(size, cell, side, isOpen)}
              disabled={!isPlaying || undefined}
              hitSlop={isOpen ? reach : 0}
              onPress={() => press(cell)}
              style={[styles.cell, spot(cell), isOpen && styles.open]}
            >
              {marked.has(cell) && <View testID={`last-${cell}`} style={[styles.last, dot(1)]} />}
              {side !== EMPTY && (
                <TurningStone
                  player={side}
                  size={Math.floor(cellSize * 0.84)}
                  delay={waveOf(cell)}
                  isNew={last?.cell === cell}
                />
              )}
              {isOpen && <View testID={`open-${cell}`} style={[styles.dot, dot(0.36)]} />}
              {isOpen && suggestion?.cell === cell && (
                <View testID={`suggested-${cell}`} style={[styles.suggested, dot(0.9)]} />
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

const sideName = (player: number) => `${SIDE_NAMES[SIDE_COLORS[player]]}方`;

function describeCell(size: number, cell: number, side: number, isOpen: boolean): string {
  const what = side !== EMPTY ? `${SIDE_NAMES[SIDE_COLORS[side]]}棋` : isOpen ? '可以下' : '空位';
  return `第${Math.floor(cell / size) + 1}排第${(cell % size) + 1}個，${what}`;
}

interface TurningStoneProps {
  player: number;
  size: number;
  /** Wait before turning over */
  delay: number;
  /** Just placed, so it lands instead of simply being there */
  isNew: boolean;
}

/** A stone that turns over whenever it changes sides, also when a move is taken back */
const TurningStone: React.FC<TurningStoneProps> = ({ player, size, delay, isNew }) => {
  const shown = useRef({ player, before: isNew ? null : player });
  if (shown.current.player !== player) shown.current = { player, before: shown.current.player };
  const { before } = shown.current;
  const progress = useRef(new Animated.Value(isNew ? 0 : 1)).current;
  const wait = useRef(delay);
  wait.current = delay;

  useLayoutEffect(() => {
    if (before === player) return;
    progress.setValue(0);
    const turning = Animated.timing(progress, {
      toValue: 1,
      duration: TURN_MS,
      delay: before === null ? 0 : wait.current,
      useNativeDriver: true,
    });
    turning.start();
    return () => turning.stop();
  }, [player, before, progress]);

  if (before === null) {
    const scale = progress.interpolate({ inputRange: [0, 1], outputRange: [1.35, 1] });
    return (
      <Animated.View style={{ opacity: progress, transform: [{ scale }] }}>
        <Stone color={SIDE_COLORS[player]} size={size} />
      </Animated.View>
    );
  }
  const turn = (outputRange: number[]) => ({
    transform: [{ scaleX: progress.interpolate({ inputRange: [0, 0.5, 1], outputRange }) }],
  });
  return (
    <View style={{ width: size, height: size }}>
      {before !== player && (
        <Animated.View style={[styles.side, turn([1, 0, 0])]}>
          <Stone color={SIDE_COLORS[before]} size={size} />
        </Animated.View>
      )}
      <Animated.View style={[styles.side, turn([0, 0, 1])]}>
        <Stone color={SIDE_COLORS[player]} size={size} />
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  frame: {
    padding: FRAME,
    borderRadius: 10,
    backgroundColor: COLORS.boardFrame,
    elevation: 6,
    shadowColor: '#2B1808',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
  },
  wood: {
    position: 'absolute',
    top: FRAME - 3,
    bottom: FRAME - 3,
    left: FRAME - 3,
    right: FRAME - 3,
    borderRadius: 4,
    overflow: 'hidden',
    backgroundColor: COLORS.board,
  },
  woodPicture: { width: '100%', height: '100%' },
  line: { position: 'absolute', backgroundColor: COLORS.boardLine, opacity: 0.6 },
  cell: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  /** Above its neighbours, so a press just beside it still counts for it */
  open: { zIndex: 1 },
  last: { position: 'absolute', backgroundColor: 'rgba(255, 246, 214, 0.95)' },
  side: { position: 'absolute' },
  dot: { backgroundColor: COLORS.move, borderWidth: 2, borderColor: COLORS.accentText },
  suggested: { position: 'absolute', borderWidth: 3, borderColor: COLORS.suggest },
});
