/**
 * Disc - One round wooden piece. The green side's pieces are painted, so that the sides can be
 * told apart without seeing colours.
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PieceDisc } from '../../components/PieceDisc';
import { COLORS, FACTION_INK } from '../../ui/theme';
import { ownerOf } from './engine';
import { SIDE_COLORS, glyphOf } from './words';

export const Disc: React.FC<{ cell: number; size: number }> = React.memo(({ cell, size }) => {
  const color = SIDE_COLORS[ownerOf(cell)];
  const glyph = glyphOf(cell);
  const isPainted = color === 'green';
  const paint = size * 0.84;
  return (
    <View style={{ width: size, height: size }}>
      <PieceDisc
        piece={{
          id: String(cell),
          type: 'King',
          factionId: '',
          isRevealed: true,
          isDead: false,
          glyph: isPainted ? '' : glyph, // Written on the paint instead
        }}
        color={color}
        size={size}
      />
      {isPainted && (
        <View
          style={[
            styles.paint,
            {
              width: paint,
              height: paint,
              borderRadius: paint / 2,
              left: (size - paint) / 2,
              top: (size - paint) / 2,
            },
          ]}
        >
          <Text
            allowFontScaling={false}
            style={[styles.glyph, { fontSize: size * 0.54, lineHeight: size * 0.7, width: size }]}
          >
            {glyph}
          </Text>
        </View>
      )}
    </View>
  );
});
Disc.displayName = 'Disc';

const styles = StyleSheet.create({
  paint: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: FACTION_INK.green,
  },
  glyph: {
    fontWeight: 'bold',
    textAlign: 'center',
    includeFontPadding: false,
    color: COLORS.accentText,
  },
});
