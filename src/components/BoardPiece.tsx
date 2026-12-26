/**
 * BoardPiece - A piece on the board that slides when it moves and turns over when flipped
 */

import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';
import { FactionColor, LastAction, Piece } from '../core/types';
import { PieceDisc } from './PieceDisc';

const HALF_FLIP_MS = 130;
/** How much a piece grows while it is off the board */
const RAISED = 1.14;

/** Longer trips take longer, but never so long that they hold up the game */
export const slideTime = (distance: number, size: number) =>
  Math.min(180 + 30 * (distance / size), 360);

/** When the piece of an action is back on the board, for whatever should happen with it */
export function landingTime({ type, fromIndex, toIndex }: LastAction, cols: number): number {
  if (type === 'flip') return HALF_FLIP_MS / 2;
  const rows = Math.floor(toIndex / cols) - Math.floor(fromIndex / cols);
  const columns = (toIndex % cols) - (fromIndex % cols);
  return slideTime(Math.hypot(rows, columns), 1) * 0.85;
}

/** Pick a piece up and put it down again, over `duration` */
const hop = (height: Animated.Value, duration: number) =>
  Animated.sequence([
    Animated.timing(height, {
      toValue: RAISED,
      duration: duration * 0.4,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }),
    Animated.timing(height, {
      toValue: 1,
      duration: duration * 0.6,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    }),
  ]);

interface BoardPieceProps {
  piece: Piece;
  color: FactionColor;
  x: number;
  y: number;
  size: number;
  isOnTop: boolean;
  isSelected: boolean;
  /** Bounce, because its side has just won */
  isWinner: boolean;
  /** Cheat mode: the person sees what it is while it is face down */
  isPeeked: boolean;
}

export const BoardPiece: React.FC<BoardPieceProps> = React.memo(
  ({ piece, color, x, y, size, isOnTop, isSelected, isWinner, isPeeked }) => {
    const position = useRef(new Animated.ValueXY({ x, y })).current;
    const flip = useRef(new Animated.Value(1)).current;
    const lift = useRef(new Animated.Value(1)).current;
    const height = useRef(new Animated.Value(1)).current;
    const [faceUp, setFaceUp] = useState(piece.isRevealed);

    const drawn = useRef({ size, x, y });

    useEffect(() => {
      const from = drawn.current;
      drawn.current = { size, x, y };
      const distance = Math.hypot(x - from.x, y - from.y);
      if (from.size !== size) {
        // The board was measured again: stay in place instead of sliding there
        position.setValue({ x, y });
      } else if (distance > 0) {
        const duration = slideTime(distance, size);
        Animated.parallel([
          Animated.timing(position, {
            toValue: { x, y },
            duration,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
          hop(height, duration),
        ]).start();
      }
    }, [position, height, size, x, y]);

    useEffect(() => {
      if (faceUp === piece.isRevealed) return;
      hop(height, HALF_FLIP_MS * 2).start();
      Animated.timing(flip, {
        toValue: 0,
        duration: HALF_FLIP_MS,
        useNativeDriver: true,
      }).start(() => {
        setFaceUp(piece.isRevealed);
        Animated.timing(flip, {
          toValue: 1,
          duration: HALF_FLIP_MS,
          useNativeDriver: true,
        }).start();
      });
    }, [flip, height, faceUp, piece.isRevealed]);

    useEffect(() => {
      Animated.timing(lift, {
        toValue: isSelected ? 1.1 : 1,
        duration: 120,
        useNativeDriver: true,
      }).start();
    }, [lift, isSelected]);

    useEffect(() => {
      if (!isWinner) return;
      const scaleTo = (toValue: number) =>
        Animated.timing(lift, { toValue, duration: 160, useNativeDriver: true });
      const bounce = Animated.sequence([
        Animated.delay(420), // After the last move has landed
        Animated.loop(Animated.sequence([scaleTo(1.16), scaleTo(1)]), { iterations: 3 }),
      ]);
      bounce.start();
      return () => bounce.stop();
    }, [lift, isWinner]);

    return (
      <Animated.View
        style={[
          styles.piece,
          { zIndex: isOnTop ? 2 : 1 },
          {
            transform: [
              { translateX: position.x },
              { translateY: position.y },
              { scaleX: flip },
              { scale: lift },
              { scale: height },
            ],
          },
        ]}
      >
        <PieceDisc piece={piece} color={color} size={size} faceUp={faceUp} isPeeked={isPeeked} />
      </Animated.View>
    );
  }
);
BoardPiece.displayName = 'BoardPiece';

interface CapturedPieceProps {
  /** When the attacker lands on it */
  hitAfter: number;
  piece: Piece;
  color: FactionColor;
  x: number;
  y: number;
  size: number;
}

/** The piece just taken: it stays until the attacker lands, then fades */
export const CapturedPiece: React.FC<CapturedPieceProps> = ({
  piece,
  color,
  x,
  y,
  size,
  hitAfter,
}) => {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      delay: hitAfter * 0.75,
      duration: 260,
      useNativeDriver: true,
    }).start();
  }, [progress, hitAfter]);

  return (
    <Animated.View
      testID="captured-piece"
      style={[
        styles.piece,
        {
          opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
          transform: [
            { translateX: x },
            { translateY: y },
            { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 1.5] }) },
          ],
        },
      ]}
    >
      <PieceDisc piece={piece} color={color} size={size} faceUp />
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  piece: { position: 'absolute', left: 0, top: 0 },
});
