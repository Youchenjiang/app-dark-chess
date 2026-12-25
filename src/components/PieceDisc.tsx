/**
 * PieceDisc - One round wooden piece, face up or face down
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { FactionColor, Piece } from '../core/types';
import { getPieceGlyph } from '../core/glyphs';
import { COLORS, FACTION_INK } from '../ui/theme';

interface PieceDiscProps {
  piece: Piece;
  color: FactionColor;
  size: number;
  faceUp?: boolean;
}

export const PieceDisc: React.FC<PieceDiscProps> = ({
  piece,
  color,
  size,
  faceUp = piece.isRevealed,
}) => {
  const ink = FACTION_INK[color];
  const round = { width: size, height: size, borderRadius: size / 2 };
  const inner = size * 0.82;

  if (!faceUp) {
    return (
      <View style={[styles.disc, round, styles.back]}>
        <View style={[styles.backRing, { width: inner, height: inner, borderRadius: inner / 2 }]} />
      </View>
    );
  }

  return (
    <View style={[styles.disc, round, styles.face, { borderColor: ink }]}>
      <View
        style={[
          styles.faceRing,
          { width: inner, height: inner, borderRadius: inner / 2, borderColor: ink },
        ]}
      />
      <Text
        allowFontScaling={false}
        style={[
          styles.glyph,
          { color: ink, fontSize: size * 0.54, lineHeight: size * 0.7, width: size },
        ]}
      >
        {getPieceGlyph(piece)}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  disc: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  face: { backgroundColor: COLORS.pieceFace, borderWidth: 2 },
  faceRing: { position: 'absolute', borderWidth: StyleSheet.hairlineWidth * 2, opacity: 0.45 },
  back: { backgroundColor: COLORS.pieceBack, borderWidth: 2, borderColor: '#7C4A1D' },
  backRing: { borderWidth: 2, borderColor: COLORS.pieceBackRing, opacity: 0.7 },
  glyph: { fontWeight: 'bold', textAlign: 'center', includeFontPadding: false },
});
