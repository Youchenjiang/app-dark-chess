/**
 * Piece - One round piece with its word, painted in the colour of its side
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSideMarks } from '../../ui/sideMarks';
import { COLORS, PIECE_PAINT } from '../../ui/theme';
import type { SideColor } from '../types';

/** Height of the side one sees, as a part of the size */
const THICK = 0.09;

interface PieceProps {
  word: string;
  color: SideColor;
  /** Across, in dp */
  size: number;
}

export const Piece: React.FC<PieceProps> = React.memo(({ word, color, size }) => {
  const { face, rim } = PIECE_PAINT[color];
  const hasMark = useSideMarks();
  const top = size * (1 - THICK);
  return (
    <View style={{ width: size, height: size }}>
      <View
        style={[
          styles.part,
          { top: size * THICK, width: size, height: top, borderRadius: size / 2 },
          { backgroundColor: rim },
        ]}
      />
      <View
        style={[
          styles.part,
          styles.face,
          {
            width: size,
            height: top,
            borderRadius: size / 2,
            borderWidth: Math.max(1, size * 0.045),
          },
          { backgroundColor: face, borderColor: rim },
        ]}
      >
        {hasMark && color !== 'red' && (
          <View
            style={[
              styles.mark,
              { width: top * 0.8, height: top * 0.8, borderRadius: top * 0.4 },
              color === 'green' && styles.dashed,
            ]}
          />
        )}
        <Text
          allowFontScaling={false}
          style={[styles.word, { fontSize: size * 0.54, lineHeight: size * 0.7 }]}
        >
          {word}
        </Text>
      </View>
    </View>
  );
});
Piece.displayName = 'Piece';

const styles = StyleSheet.create({
  part: { position: 'absolute', left: 0 },
  face: { top: 0, alignItems: 'center', justifyContent: 'center' },
  mark: { position: 'absolute', borderWidth: 1, borderColor: COLORS.accentText },
  dashed: { borderStyle: 'dashed' },
  word: {
    fontWeight: 'bold',
    textAlign: 'center',
    color: COLORS.accentText,
    includeFontPadding: false,
  },
});
