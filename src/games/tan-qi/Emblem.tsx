/**
 * Emblem - One piece knocks another off the sand, for the menu
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { EMBLEM_INSIDE, EmblemBoard } from '../../components/EmblemBoard';
import { COLORS } from '../../ui/theme';
import { Piece } from './Piece';

export const Emblem: React.FC<{ size: number }> = ({ size: outside }) => {
  const size = outside * EMBLEM_INSIDE;
  const at = (x: number, y: number, across: number) => ({
    position: 'absolute' as const,
    left: (x - across / 2) * size,
    top: (y - across / 2) * size,
    width: across * size,
    height: across * size,
    borderRadius: (across * size) / 2,
  });
  return (
    <EmblemBoard size={outside}>
      <View style={{ width: size, height: size }}>
        <View style={[at(0.42, 0.58, 1.06), styles.drop]} />
        <View style={[at(0.42, 0.58, 0.96), styles.sand]} />
        {[0, 1, 2].map(i => (
          <View
            key={i}
            style={[at(0.13 + i * 0.075, 0.87 - i * 0.075, 0.05 + i * 0.012), styles.dot]}
          />
        ))}
        <View style={at(0.46, 0.54, 0.44)}>
          <Piece word="將" color="red" size={size * 0.44} />
        </View>
        <View style={at(0.77, 0.24, 0.38)}>
          <Piece word="卒" color="black" size={size * 0.38} />
        </View>
      </View>
    </EmblemBoard>
  );
};

const styles = StyleSheet.create({
  drop: { backgroundColor: '#B98A55' },
  sand: { backgroundColor: '#F0D9A8' },
  dot: { backgroundColor: COLORS.boardFrame },
});
