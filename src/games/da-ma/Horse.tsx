/**
 * Horse - One horse coin, or several on top of each other. With the marks switched on, the green
 * ones have eight corners.
 */

import React from 'react';
import { Image, ImageSourcePropType, StyleSheet, Text, View } from 'react-native';
import { useSideMarks } from '../../ui/sideMarks';
import type { SideColor } from '../types';

export const PICTURES: Record<SideColor, ImageSourcePropType> = {
  red: require('./images/horse-red.png'),
  green: require('./images/horse-green.png'),
  black: require('./images/horse-black.png'),
};
export const MARKED_GREEN: ImageSourcePropType = require('./images/horse-green-marked.png');

export const Horse: React.FC<{ color: SideColor; size: number }> = ({ color, size }) => {
  const isMarked = useSideMarks() && color === 'green';
  return (
    <Image
      source={isMarked ? MARKED_GREEN : PICTURES[color]}
      fadeDuration={0}
      style={{ width: size, height: size }}
    />
  );
};

/** How far each horse sticks out above the one below, as a share of its size */
const STEP = 0.17;
/** Of a higher stack, only the number tells how many */
const MOST_SHOWN = 3;

interface HorsesProps {
  color: SideColor;
  size: number;
  count: number;
  /** Wraps the top one, which is the one that moves */
  wrapTop?: (horse: React.ReactElement) => React.ReactElement;
}

/** Fits a square of `size`; more horses only stand closer together */
export const Horses: React.FC<HorsesProps> = ({ color, size, count, wrapTop }) => {
  const shown = Math.min(count, MOST_SHOWN);
  const rise = STEP * (shown - 1);
  const horse = size / (1 + rise);
  return (
    <View style={{ width: size, height: size }}>
      {Array.from({ length: shown }, (_, i) => {
        const isTop = i === shown - 1;
        const top = STEP * horse * (shown - 1 - i);
        const piece = <Horse color={color} size={horse} />;
        return (
          <View key={i} style={[styles.horse, { top, left: (size - horse) / 2 }]}>
            {isTop && wrapTop ? wrapTop(piece) : piece}
          </View>
        );
      })}
      {count > 1 && <Count count={count} size={size} />}
    </View>
  );
};

const Count: React.FC<{ count: number; size: number }> = ({ count, size }) => {
  const width = Math.max(14, size * 0.38);
  return (
    <View style={[styles.count, { width, height: width, borderRadius: width / 2 }]}>
      <Text
        allowFontScaling={false}
        style={[styles.number, { fontSize: width * 0.72, lineHeight: width * 0.94 }]}
      >
        {count}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  horse: { position: 'absolute' },
  count: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFAF1',
  },
  number: { fontWeight: 'bold', color: '#3B2A1A', includeFontPadding: false },
});
