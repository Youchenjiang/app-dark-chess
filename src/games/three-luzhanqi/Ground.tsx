/**
 * Ground - The empty board: railways, roads, camps and headquarters
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { COLORS } from '../../ui/theme';
import { Geometry } from './geometry';
import { NODES, RAILWAYS, ROADS, isBase, isCamp } from './map';

interface Point {
  x: number;
  y: number;
}

/** A straight stroke from a to b */
const Stroke: React.FC<{ a: Point; b: Point; thick: number; color: string }> = ({
  a,
  b,
  thick,
  color,
}) => {
  // Half a stroke longer at both ends, so that corners close
  const length = Math.hypot(b.x - a.x, b.y - a.y) + thick;
  return (
    <View
      style={{
        position: 'absolute',
        left: (a.x + b.x) / 2 - length / 2,
        top: (a.y + b.y) / 2 - thick / 2,
        width: length,
        height: thick,
        backgroundColor: color,
        transform: [{ rotate: `${Math.atan2(b.y - a.y, b.x - a.x)}rad` }],
      }}
    />
  );
};

const RAIL = '#5B3516';
const RAIL_LIGHT = '#F1DDB5';

/** Points along a railway, with a round turn where it goes back up between the two rivals */
function trace(line: number[], spots: Geometry['spots']): Point[] {
  const points: Point[] = [];
  line.forEach((node, i) => {
    const here = spots[node];
    const before = spots[line[i - 1]];
    if (before && Math.abs(before.y - here.y) < 0.5 && i === line.length / 2 && line.length > 5) {
      const radius = Math.abs(here.x - before.x) / 2;
      for (let step = 0; step <= 8; step++) {
        const angle = (Math.PI * step) / 8;
        points.push({
          x: (before.x + here.x) / 2 + (Math.cos(angle) * (before.x - here.x)) / 2,
          y: here.y + here.height * 0.5 + Math.sin(angle) * Math.min(radius, here.height * 0.5),
        });
      }
    }
    points.push(here);
  });
  return points;
}

export const Ground: React.FC<{ geometry: Geometry }> = React.memo(({ geometry }) => {
  const { spots, pieceWidth, pieceHeight } = geometry;
  const rails = RAILWAYS.map(line => trace(line, spots));
  const strokes = (thick: number, color: string) =>
    rails.flatMap((points, line) =>
      points
        .slice(1)
        .map((b, i) => (
          <Stroke key={`${thick}-${line}-${i}`} a={points[i]} b={b} thick={thick} color={color} />
        ))
    );

  return (
    <View style={StyleSheet.absoluteFill}>
      {ROADS.map(([a, b]) => (
        <Stroke key={`${a}-${b}`} a={spots[a]} b={spots[b]} thick={1.5} color={COLORS.boardLine} />
      ))}
      {strokes(5, RAIL)}
      {strokes(1.5, RAIL_LIGHT)}
      {Array.from({ length: NODES }, (_, node) => {
        const { x, y, scale } = spots[node];
        const width = pieceWidth * scale;
        const height = pieceHeight * scale;
        const round = Math.min(width, height);
        const size = isCamp(node)
          ? { width: round, height: round, borderRadius: round / 2 }
          : { width: width * 0.86, height: height * 0.7, borderRadius: 4 * scale };
        return (
          <View
            key={node}
            style={[
              styles.place,
              isCamp(node) && styles.camp,
              isBase(node) && styles.base,
              size,
              { left: x - size.width / 2, top: y - size.height / 2 },
            ]}
          />
        );
      })}
    </View>
  );
});
Ground.displayName = 'Ground';

const styles = StyleSheet.create({
  place: {
    position: 'absolute',
    borderWidth: 1.5,
    borderColor: COLORS.boardLine,
    backgroundColor: '#F0D3A1',
  },
  camp: { borderWidth: 2.5, borderColor: COLORS.boardLine, backgroundColor: '#F8E9CB' },
  base: { borderColor: '#5B3516', backgroundColor: '#8C5A2B' },
});
