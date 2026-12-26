/**
 * Stone - One round stone. The colours also differ in brightness, and in the mark cut into them:
 * none, a square and a ring. So the sides can be told apart without seeing colour.
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { SideColor } from '../types';

const PAINT: Record<SideColor, { rim: string; face: string; mark?: string }> = {
  black: { rim: '#0F0D0C', face: '#2E2A27' },
  green: { rim: '#3F7F54', face: '#8CCB9C', mark: '#1D5A33' },
  red: { rim: '#7E1A13', face: '#C63A2C', mark: '#FFE9CF' },
};

const round = (size: number) => ({ width: size, height: size, borderRadius: size / 2 });

export const Stone: React.FC<{ color: SideColor; size: number }> = ({ color, size }) => {
  const { rim, face, mark } = PAINT[color];
  const inner = size * 0.86;
  const hole = size * 0.3;
  return (
    <View style={[styles.stone, round(size), { backgroundColor: rim }]}>
      {/* The face sits a little high, which leaves a thicker edge below */}
      <View
        style={[styles.stone, round(inner), { backgroundColor: face, marginBottom: size * 0.05 }]}
      >
        {color === 'green' && (
          // A square hole, like an old coin
          <View style={{ width: hole, height: hole, borderRadius: 1, backgroundColor: mark }} />
        )}
        {color === 'red' && (
          <View style={[round(size * 0.5), { borderWidth: size * 0.09, borderColor: mark }]} />
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  stone: { alignItems: 'center', justifyContent: 'center' },
});
