/**
 * Emblem - One figure rides at another on the sand, for the menu
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { EMBLEM_INSIDE, EmblemBoard } from '../../components/EmblemBoard';
import { Ground, circle } from './Ground';
import { Piece, placeOf } from './Piece';

export const Emblem: React.FC<{ size: number }> = ({ size: outside }) => {
  const size = outside * EMBLEM_INSIDE;
  const reach = size * 0.62;
  return (
    <EmblemBoard size={outside}>
      <View style={{ width: size, height: size }}>
        <Ground at={[size * 0.5, size * 0.66]} reach={reach}>
          <View style={[circle(reach, size * 0.6), styles.bank]} />
          <View style={[circle(reach, size * 0.5), styles.sand]} />
        </Ground>
        <View style={[styles.piece, placeOf([size * 0.74, size * 0.6], size * 0.0021)]}>
          <Piece kind={4} color="black" unit={size * 0.0021} isFacingLeft />
        </View>
        <View style={[styles.piece, placeOf([size * 0.34, size * 0.74], size * 0.0025)]}>
          <Piece kind={0} color="red" unit={size * 0.0025} />
        </View>
      </View>
    </EmblemBoard>
  );
};

const styles = StyleSheet.create({
  piece: { position: 'absolute' },
  bank: { backgroundColor: '#B98A55' },
  sand: { backgroundColor: '#F0D9A8' },
});
