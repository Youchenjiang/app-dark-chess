/**
 * Emblem - The star with a marble of each side, for the menu
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { EMBLEM_INSIDE, EmblemBoard } from '../../components/EmblemBoard';
import { COLORS } from '../../ui/theme';
import { Marble } from './Marble';

const ROW = Math.sqrt(3) / 2;
/** A star of thirteen: one in the middle, six around it and the six points */
const AROUND = [0, 1, 2, 3, 4, 5].map(i => (i * Math.PI) / 3);
const SPOTS = [
  { x: 0, y: 0 },
  ...AROUND.map(a => ({ x: Math.cos(a), y: Math.sin(a) })),
  ...AROUND.map(a => ({ x: 2 * ROW * Math.sin(a), y: 2 * ROW * Math.cos(a) })),
];
const MARBLE = 1.5;
/** Every other point, the way three players sit */
const MARBLES = [
  { spot: SPOTS[7], color: 'red' },
  { spot: SPOTS[9], color: 'black' },
  { spot: SPOTS[11], color: 'green' },
] as const;

export const Emblem: React.FC<{ size: number }> = ({ size: outside }) => {
  const size = outside * EMBLEM_INSIDE * 0.92;
  const unit = size / (4 * ROW + MARBLE);
  const at = ({ x, y }: { x: number; y: number }, width: number) => ({
    position: 'absolute' as const,
    left: size / 2 + x * unit - width / 2,
    top: size / 2 + y * unit - width / 2,
  });
  const hole = unit * 0.5;
  return (
    <EmblemBoard size={outside}>
      <View style={{ width: size, height: size }}>
        {SPOTS.map((spot, i) => (
          <View
            key={i}
            style={[styles.hole, { width: hole, height: hole, borderRadius: hole }, at(spot, hole)]}
          />
        ))}
        {MARBLES.map(({ spot, color }) => (
          <View key={color} style={at(spot, unit * MARBLE)}>
            <Marble color={color} size={unit * MARBLE} />
          </View>
        ))}
      </View>
    </EmblemBoard>
  );
};

const styles = StyleSheet.create({
  hole: { backgroundColor: COLORS.boardLine, opacity: 0.55 },
});
