/**
 * Sling - A piece that is pulled back: the bands that hold it, and the way it will go
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { COLORS } from '../../ui/theme';
import type { Spot } from './physics';

interface SlingProps {
  /** Where it stands, on the screen */
  from: Spot;
  /** From there to where it is pulled, in dp */
  pull: Spot;
  /** 0 to 1; 0 when it is too short to count */
  strength: number;
  /** Of the piece, across, in dp */
  size: number;
  /** Longest line in front of it, in dp */
  reach: number;
  testID?: string;
}

const DOTS = 9;

export const Sling: React.FC<SlingProps> = ({ from, pull, strength, size, reach, testID }) => {
  const [x, y] = from;
  const length = Math.sqrt(pull[0] ** 2 + pull[1] ** 2);
  if (length < 1) return null;
  const [wx, wy] = [-pull[0] / length, -pull[1] / length];
  const angle = `${Math.atan2(pull[1], pull[0])}rad`;
  /** Two bands, from both sides of where it stood to where it is held */
  const bands = [-1, 1].map(side => {
    const bx = x + -wy * side * size * 0.4;
    const by = y + wx * side * size * 0.4;
    const [ex, ey] = [x + pull[0] - bx, y + pull[1] - by];
    const long = Math.sqrt(ex * ex + ey * ey);
    return { side, long, mx: bx + ex / 2, my: by + ey / 2, turn: `${Math.atan2(ey, ex)}rad` };
  });
  const far = size * 0.5 + 8 + strength * reach;
  const step = (far - size * 0.5) / DOTS;
  const head = 11 + strength * 7;
  return (
    <View testID={testID} pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View
        style={[
          styles.place,
          { left: x - size / 2, top: y - size / 2, width: size, height: size },
          { borderRadius: size / 2 },
        ]}
      />
      {bands.map(({ side, long, mx, my, turn }) => (
        <View
          key={side}
          style={[
            styles.band,
            { left: mx - long / 2, top: my - 2.5, width: long, transform: [{ rotate: turn }] },
          ]}
        />
      ))}
      {strength > 0 && (
        <>
          {Array.from({ length: DOTS }, (_, i) => {
            const at = size * 0.5 + step * (i + 0.6);
            const dot = 4 + (2.5 * i) / DOTS;
            return (
              <View
                key={i}
                style={[
                  styles.dot,
                  { left: x + wx * at - dot / 2, top: y + wy * at - dot / 2 },
                  { width: dot, height: dot, borderRadius: dot / 2 },
                ]}
              />
            );
          })}
          <View
            style={[
              styles.head,
              {
                left: x + wx * (far + head * 0.4) - head / 2,
                top: y + wy * (far + head * 0.4) - head / 2,
                borderTopWidth: head / 2,
                borderBottomWidth: head / 2,
                borderRightWidth: head,
                transform: [{ rotate: angle }],
              },
            ]}
          />
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  place: { position: 'absolute', backgroundColor: 'rgba(90, 55, 20, 0.28)' },
  band: { position: 'absolute', height: 5, borderRadius: 2.5, backgroundColor: '#6B3A17' },
  dot: { position: 'absolute', backgroundColor: COLORS.boardFrame },
  head: {
    position: 'absolute',
    width: 0,
    height: 0,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderRightColor: COLORS.boardFrame,
  },
});
