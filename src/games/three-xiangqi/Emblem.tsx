/**
 * Emblem - Three generals around the point where their rivers meet
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { COLORS } from '../../ui/theme';
import { Disc } from './Disc';
import { GENERAL, toCell } from './engine';

/** The three rivers: which way each runs, and how far until the edge of the picture */
const ARMS = [
  { turn: 0, reach: 0.5 },
  { turn: 120, reach: 0.56 },
  { turn: 240, reach: 0.56 },
];

export const Emblem: React.FC<{ size: number }> = ({ size }) => {
  const disc = size * 0.4;
  const edge = size * 0.05;
  const inner = size - edge * 2;
  const generals = [
    { side: 0, left: (inner - disc) / 2, top: inner - disc - size * 0.03 },
    { side: 1, left: inner - disc - size * 0.03, top: size * 0.07 },
    { side: 2, left: size * 0.03, top: size * 0.07 },
  ];
  return (
    <View
      style={[
        styles.board,
        { width: size, height: size, borderRadius: size * 0.18, borderWidth: edge },
      ]}
    >
      {ARMS.map(({ turn, reach }) => (
        <View
          key={turn}
          style={[
            styles.river,
            {
              width: size * 0.09,
              height: inner * reach * 2,
              left: inner / 2 - size * 0.045,
              top: inner * (0.5 - reach),
              transform: [{ rotate: `${turn}deg` }],
            },
          ]}
        >
          <View style={styles.water} />
        </View>
      ))}
      {generals.map(({ side, left, top }) => (
        <View key={side} style={[styles.piece, { left, top }]}>
          <Disc cell={toCell(side, side, GENERAL)} size={disc} />
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  board: { overflow: 'hidden', backgroundColor: COLORS.board, borderColor: COLORS.boardFrame },
  /** Twice as long as it shows, so that it turns around the middle of the board */
  river: { position: 'absolute' },
  water: { height: '50%', backgroundColor: '#A9A78A' },
  piece: { position: 'absolute' },
});
