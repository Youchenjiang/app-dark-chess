/**
 * Die - One die with its dots in the colour of whoever threw it
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';

/** Dots by face, on a grid of three by three counted from the top left */
const DOTS: Record<number, number[]> = {
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

interface DieProps {
  value: number;
  size: number;
  ink: string;
  /** Already used */
  isUsed?: boolean;
}

export const Die: React.FC<DieProps> = ({ value, size, ink, isUsed = false }) => {
  const dot = size * (value === 1 ? 0.28 : 0.19);
  const at = (step: number) => size * (0.25 + 0.25 * step) - dot / 2;
  return (
    <View
      style={[
        styles.die,
        { width: size, height: size, borderRadius: size * 0.2 },
        isUsed && styles.used,
      ]}
    >
      {DOTS[value].map(spot => (
        <View
          key={spot}
          style={[
            styles.dot,
            {
              left: at(spot % 3),
              top: at(Math.floor(spot / 3)),
              width: dot,
              height: dot,
              borderRadius: dot / 2,
              backgroundColor: ink,
            },
          ]}
        />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  die: {
    backgroundColor: '#FFFAF1',
    elevation: 3,
    shadowColor: '#2B1808',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 2,
  },
  used: { opacity: 0.3, elevation: 0, shadowOpacity: 0 },
  dot: { position: 'absolute' },
});
