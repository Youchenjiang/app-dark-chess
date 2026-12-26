/**
 * Marble - One piece. With the marks switched on, green has a stripe and black a dot.
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useSideMarks } from '../../ui/sideMarks';
import { PIECE_PAINT } from '../../ui/theme';
import type { SideColor } from '../types';

export const Marble: React.FC<{ color: SideColor; size: number }> = ({ color, size }) => {
  const isMarked = useSideMarks();
  const oval = (width: number, height: number) => ({
    width: width * size,
    height: height * size,
    borderRadius: size,
  });

  return (
    <View
      style={[
        styles.marble,
        oval(1, 1),
        { backgroundColor: PIECE_PAINT[color].face, borderWidth: Math.max(1, size * 0.05) },
      ]}
    >
      {isMarked && color === 'green' && (
        <View style={[styles.pattern, styles.slanted, oval(0.24, 0.78)]} />
      )}
      {isMarked && color === 'black' && <View style={[styles.pattern, oval(0.28, 0.28)]} />}
      <View style={[styles.shine, oval(0.26, 0.18), { left: size * 0.14, top: size * 0.12 }]} />
    </View>
  );
};

const styles = StyleSheet.create({
  marble: {
    alignItems: 'center',
    justifyContent: 'center',
    borderColor: 'rgba(0, 0, 0, 0.28)',
  },
  pattern: { backgroundColor: '#F5DFB6' },
  slanted: { transform: [{ rotate: '40deg' }] },
  shine: {
    position: 'absolute',
    backgroundColor: 'rgba(255, 255, 255, 0.5)',
    transform: [{ rotate: '-35deg' }],
  },
});
