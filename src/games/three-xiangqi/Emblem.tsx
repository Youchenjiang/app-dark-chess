/**
 * Emblem - Three generals around the point where their rivers meet
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { EMBLEM_INSIDE, EmblemBoard } from '../../components/EmblemBoard';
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
  const inner = size * EMBLEM_INSIDE;
  const generals = [
    { side: 0, left: (inner - disc) / 2, top: inner - disc - size * 0.03 },
    { side: 1, left: inner - disc - size * 0.03, top: size * 0.07 },
    { side: 2, left: size * 0.03, top: size * 0.07 },
  ];
  return (
    <EmblemBoard size={size}>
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
    </EmblemBoard>
  );
};

const styles = StyleSheet.create({
  /** Twice as long as it shows, so that it turns around the middle of the board */
  river: { position: 'absolute' },
  water: { height: '50%', backgroundColor: '#A9A78A' },
  piece: { position: 'absolute' },
});
