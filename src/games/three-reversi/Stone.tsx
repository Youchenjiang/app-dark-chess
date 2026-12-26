/**
 * Stone - One round stone. With the marks switched on, green has a square cut into it and red a ring.
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useSideMarks } from '../../ui/sideMarks';
import { PIECE_PAINT } from '../../ui/theme';
import type { SideColor } from '../types';

const round = (size: number) => ({ width: size, height: size, borderRadius: size / 2 });

export const Stone: React.FC<{ color: SideColor; size: number }> = ({ color, size }) => {
  const isMarked = useSideMarks();
  const { rim, face } = PIECE_PAINT[color];
  const inner = size * 0.86;
  const hole = size * 0.3;
  return (
    <View style={[styles.stone, round(size), { backgroundColor: rim }]}>
      {/* The face sits a little high, which leaves a thicker edge below */}
      <View
        style={[styles.stone, round(inner), { backgroundColor: face, marginBottom: size * 0.05 }]}
      >
        {isMarked && color === 'green' && (
          // A square hole, like an old coin
          <View style={[styles.hole, { width: hole, height: hole }]} />
        )}
        {isMarked && color === 'red' && (
          <View style={[styles.ring, round(size * 0.5), { borderWidth: size * 0.09 }]} />
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  stone: { alignItems: 'center', justifyContent: 'center' },
  hole: { borderRadius: 1, backgroundColor: '#1D5A33' },
  ring: { borderColor: '#FFE9CF' },
});
