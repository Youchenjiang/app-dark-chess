/**
 * Arena - The round field of sand, with a fence around it at first
 */

import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { COLORS } from '../../ui/theme';
import { EDGE } from './layout';
import type { Spot } from './physics';

const SAND = require('./images/sand.jpg');
const POSTS = 30;

interface ArenaProps {
  middle: Spot;
  unit: number;
  radius: number;
  isFenced: boolean;
  /** How far the sand will reach when the next round begins, if that is less */
  nextRadius: number | null;
}

export const Arena: React.FC<ArenaProps> = React.memo(
  ({ middle: [x, y], unit, radius, isFenced, nextRadius }) => {
    const circle = (units: number) => {
      const half = units * unit;
      return {
        position: 'absolute' as const,
        left: x - half,
        top: y - half,
        width: half * 2,
        height: half * 2,
        borderRadius: half,
      };
    };
    const post = Math.max(5, 30 * unit);
    return (
      <>
        {/* The drop at the edge, so that one sees where the sand ends */}
        <View style={[circle(radius + EDGE), styles.drop]} />
        <View testID="arena" style={[circle(radius), styles.sand]}>
          <Image source={SAND} fadeDuration={0} resizeMode="cover" style={styles.picture} />
        </View>
        <View style={[circle(radius), styles.rim]} />
        <View style={[circle(radius * 0.36), styles.line]} />
        <View style={[circle(26), styles.point]} />
        {nextRadius !== null && <View style={[circle(nextRadius), styles.crack]} />}
        {isFenced && (
          <View testID="fence" style={StyleSheet.absoluteFill}>
            <View style={[circle(radius + EDGE * 0.35), styles.rope]} />
            {Array.from({ length: POSTS }, (_, i) => {
              const angle = (i * 2 * Math.PI) / POSTS;
              const far = (radius + EDGE * 0.2) * unit;
              return (
                <View
                  key={i}
                  style={[
                    styles.post,
                    {
                      left: x + Math.cos(angle) * far - post / 2,
                      top: y + Math.sin(angle) * far - post / 2,
                      width: post,
                      height: post,
                      borderRadius: post / 2,
                    },
                  ]}
                />
              );
            })}
          </View>
        )}
      </>
    );
  }
);
Arena.displayName = 'Arena';

const styles = StyleSheet.create({
  drop: { backgroundColor: '#B98A55' },
  sand: { overflow: 'hidden', backgroundColor: '#E7CB95' },
  picture: { width: '100%', height: '100%' },
  rim: { borderWidth: 2, borderColor: '#F6E3BB' },
  line: { borderWidth: 1.5, borderColor: 'rgba(140, 90, 43, 0.35)' },
  point: { backgroundColor: 'rgba(140, 90, 43, 0.35)' },
  crack: { borderWidth: 2, borderStyle: 'dashed', borderColor: COLORS.warning },
  rope: { borderWidth: 3, borderColor: COLORS.boardFrame },
  post: { position: 'absolute', backgroundColor: COLORS.boardFrame },
});
