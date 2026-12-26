/**
 * Arena - The pit of sand in the desert, with a fence around it at first
 */

import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { COLORS } from '../../ui/theme';
import { ARENA } from './engine';
import { Ground, circle } from './Ground';
import { BANK, TILT } from './layout';
import type { Spot } from './physics';

const SAND = require('./images/sand.jpg');
const DESERT = require('./images/desert.jpg');
const ROCKS = require('./images/rocks.png');
const GRASS = require('./images/grass.png');

/** What lies around it: where, as parts of the arena's radius, and how large, in dp */
const AROUND: [picture: number, x: number, y: number, width: number, isTurned: boolean][] = [
  [ROCKS, -0.86, -0.86, 46, false],
  [GRASS, 0.88, -0.84, 46, false],
  [GRASS, -0.88, 0.9, 46, true],
  [ROCKS, 0.85, 0.94, 50, true],
];

interface ArenaProps {
  /** Of the whole board, in dp */
  width: number;
  height: number;
  middle: Spot;
  unit: number;
  radius: number;
  /** How far the sand will reach when the next round begins, if that is less */
  nextRadius: number | null;
}

export const Arena: React.FC<ArenaProps> = React.memo(
  ({ width, height, middle, unit, radius, nextRadius }) => {
    const reach = (ARENA + BANK * 2) * unit;
    const [x, y] = middle;
    return (
      <View style={[styles.desert, { width, height }]}>
        <Image source={DESERT} fadeDuration={0} resizeMode="stretch" style={{ width, height }} />
        <Ground at={middle} reach={reach} testID="arena">
          <View style={[circle(reach, (radius + BANK + 14) * unit, [3, 9]), styles.shade]} />
          <View style={[circle(reach, (radius + BANK) * unit), styles.bank]} />
          <View style={[circle(reach, (radius + 20) * unit, [0, -3]), styles.wall]} />
          <View style={[circle(reach, radius * unit), styles.sand]}>
            <Image source={SAND} fadeDuration={0} resizeMode="cover" style={styles.picture} />
          </View>
          <View style={[circle(reach, radius * unit), styles.rim]} />
          {nextRadius !== null && <View style={[circle(reach, nextRadius * unit), styles.crack]} />}
        </Ground>
        {AROUND.map(([source, ax, ay, across, isTurned], i) => (
          <Image
            key={i}
            source={source}
            fadeDuration={0}
            style={[
              styles.around,
              {
                left: x + ax * ARENA * unit - across / 2,
                top: y + ay * ARENA * unit * TILT - across / 3,
                width: across,
                height: across * (source === ROCKS ? 0.48 : 0.625),
              },
              isTurned && styles.turned,
            ]}
          />
        ))}
      </View>
    );
  }
);
Arena.displayName = 'Arena';

const POSTS = 28;
const POST_HEIGHT = 74;

interface FenceProps {
  middle: Spot;
  unit: number;
  radius: number;
  /** The far half stands behind the pieces, the near half before them */
  isNear: boolean;
}

/** Posts with a rope from one to the next */
export const Fence: React.FC<FenceProps> = React.memo(
  ({ middle: [x, y], unit, radius, isNear }) => {
    const far = (radius + 26) * unit;
    const high = POST_HEIGHT * unit;
    const thick = Math.max(3, 17 * unit);
    const footOf = (i: number): Spot => {
      const angle = (i * 2 * Math.PI) / POSTS;
      return [x + Math.cos(angle) * far, y + Math.sin(angle) * far * TILT];
    };
    const half = Array.from({ length: POSTS / 2 }, (_, i) => (isNear ? i : i + POSTS / 2));
    return (
      <View testID={isNear ? 'fence' : undefined} style={StyleSheet.absoluteFill}>
        {half.map(i => {
          const [ax, ay] = footOf(i);
          const [bx, by] = footOf(i + 1);
          const long = Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2);
          return (
            <React.Fragment key={i}>
              <View
                style={[
                  styles.rope,
                  {
                    left: (ax + bx) / 2 - long / 2,
                    top: (ay + by) / 2 - high * 0.72 - 1,
                    width: long,
                    transform: [{ rotate: `${Math.atan2(by - ay, bx - ax)}rad` }],
                  },
                ]}
              />
              <View
                style={[
                  styles.post,
                  { left: ax - thick / 2, top: ay - high, width: thick, height: high },
                ]}
              />
            </React.Fragment>
          );
        })}
      </View>
    );
  }
);
Fence.displayName = 'Fence';

const styles = StyleSheet.create({
  desert: { position: 'absolute', overflow: 'hidden', borderRadius: 14 },
  shade: { backgroundColor: 'rgba(94, 60, 24, 0.22)' },
  bank: { backgroundColor: '#DFC08D', borderWidth: 1.5, borderColor: '#F8E6BF' },
  wall: { backgroundColor: '#8F6536' },
  sand: { overflow: 'hidden', backgroundColor: '#E7CB95' },
  picture: { width: '100%', height: '100%' },
  rim: { borderWidth: 1.5, borderColor: '#FBE9C2' },
  crack: { borderWidth: 2.5, borderStyle: 'dashed', borderColor: COLORS.warning },
  around: { position: 'absolute' },
  turned: { transform: [{ scaleX: -1 }] },
  rope: { position: 'absolute', height: 2, backgroundColor: '#A9763C' },
  post: { position: 'absolute', borderRadius: 2, backgroundColor: COLORS.boardFrame },
});
