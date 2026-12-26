/**
 * WinnerPicture - Everybody else goes out one after another, and the last one standing wins
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { COLORS } from '../ui/theme';
import { Icon } from './IconButton';
import { Actor, Spot, Stage } from './Stage';

type Drawn = (size: number) => React.ReactNode;

interface OutProps {
  at: Spot;
  size: number;
  /** The moment by which it is out */
  by: number;
  children: React.ReactNode;
}

/** Something that goes pale and is crossed out */
export const Out: React.FC<OutProps> = ({ at, size, by, children }) => (
  <>
    <Actor at={at} size={size} fades={by}>
      {children}
    </Actor>
    <Actor at={at} size={size} comes={by}>
      <Icon name="close" size={size} color={COLORS.capture} />
    </Actor>
  </>
);

interface WinnerPictureProps {
  width: number;
  height: number;
  isPlaying: boolean;
  winner: Drawn;
  others: Drawn[];
}

export const WinnerPicture: React.FC<WinnerPictureProps> = ({
  width,
  height,
  isPlaying,
  winner,
  others,
}) => {
  const size = Math.floor(height * 0.4);
  const small = Math.floor(height * 0.3);
  const ring = size + 18;
  const end = others.length + 1;
  const top: Spot = [width / 2, ring * 0.62];
  return (
    <Stage {...{ width, height, isPlaying }} moments={end + 1} still={end}>
      <Actor at={top} size={ring} comes={end}>
        <View style={[styles.ring, { width: ring, height: ring, borderRadius: ring / 2 }]} />
      </Actor>
      <Actor at={top} size={size} grows={[end]}>
        {winner(size)}
      </Actor>
      {others.map((draw, i) => (
        <Out
          key={i}
          at={[width / 2 + (i - (others.length - 1) / 2) * (small + 24), height - small * 0.62]}
          size={small}
          by={i + 1}
        >
          {draw(small)}
        </Out>
      ))}
    </Stage>
  );
};

const styles = StyleSheet.create({ ring: { borderWidth: 4, borderColor: COLORS.select } });
