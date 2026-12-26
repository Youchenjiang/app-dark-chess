/**
 * WinnerPicture - The last one standing above everybody else, crossed out
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { COLORS } from '../ui/theme';
import { Icon } from './IconButton';

type Drawn = (size: number) => React.ReactNode;

/** Something that is no longer in the game */
export const Out: React.FC<{ size: number; children: React.ReactNode }> = ({ size, children }) => (
  <View style={styles.out}>
    <View style={styles.faded}>{children}</View>
    <View style={styles.cross}>
      <Icon name="close" size={size} color={COLORS.capture} />
    </View>
  </View>
);

interface WinnerPictureProps {
  height: number;
  winner: Drawn;
  others: Drawn[];
}

export const WinnerPicture: React.FC<WinnerPictureProps> = ({ height, winner, others }) => {
  const size = Math.floor(height * 0.4);
  const small = Math.floor(height * 0.3);
  return (
    <View style={styles.picture}>
      <View style={[styles.winner, { borderRadius: size }]}>{winner(size)}</View>
      <View style={styles.others}>
        {others.map((draw, i) => (
          <Out key={i} size={small}>
            {draw(small)}
          </Out>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  picture: { alignItems: 'center', gap: 8 },
  winner: { padding: 5, borderWidth: 4, borderColor: COLORS.select },
  others: { flexDirection: 'row', gap: 16 },
  out: { alignItems: 'center', justifyContent: 'center' },
  faded: { opacity: 0.45 },
  cross: { position: 'absolute' },
});
