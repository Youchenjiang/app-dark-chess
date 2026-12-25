/**
 * BoardPiece - A piece on the board that slides when it moves and turns over when flipped
 */

import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';
import { FactionColor, Piece } from '../core/types';
import { PieceDisc } from './PieceDisc';

const SLIDE_MS = 220;
const HALF_FLIP_MS = 110;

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
}

export const BoardPiece: React.FC<BoardPieceProps> = React.memo(
  ({ piece, color, x, y, size, isOnTop, isSelected, isWinner }) => {
    const position = useRef(new Animated.ValueXY({ x, y })).current;
    const flip = useRef(new Animated.Value(1)).current;
    const lift = useRef(new Animated.Value(1)).current;
    const [faceUp, setFaceUp] = useState(piece.isRevealed);

    const drawnSize = useRef(size);

    useEffect(() => {
      if (drawnSize.current !== size) {
        // The board was measured again: stay in place instead of sliding there
        drawnSize.current = size;
        position.setValue({ x, y });
        return;
      }
      Animated.timing(position, {
        toValue: { x, y },
        duration: SLIDE_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    }, [position, size, x, y]);

    useEffect(() => {
      if (faceUp === piece.isRevealed) return;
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
    }, [flip, faceUp, piece.isRevealed]);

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
        Animated.delay(SLIDE_MS + 60),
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
            ],
          },
        ]}
      >
        <PieceDisc piece={piece} color={color} size={size} faceUp={faceUp} />
      </Animated.View>
    );
  }
);
BoardPiece.displayName = 'BoardPiece';

interface CapturedPieceProps {
  piece: Piece;
  color: FactionColor;
  x: number;
  y: number;
  size: number;
}

/** The piece just taken: it stays under the attacker for a moment, then fades */
export const CapturedPiece: React.FC<CapturedPieceProps> = ({ piece, color, x, y, size }) => {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      delay: SLIDE_MS / 2,
      duration: 260,
      useNativeDriver: true,
    }).start();
  }, [progress]);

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
