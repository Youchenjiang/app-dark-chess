/**
 * PieceDisc - One round wooden piece, face up or face down. With the marks switched on, the green
 * ones are painted.
 */

import React from 'react';
import { Image, ImageSourcePropType, StyleSheet, Text, View } from 'react-native';
import { FactionColor, Piece, PieceType } from '../core/types';
import { getPieceGlyph } from '../core/glyphs';
import { useSideMarks } from '../ui/sideMarks';
import { COLORS, FACTION_INK } from '../ui/theme';

const FACE = require('../../assets/game/piece-face.png');
const BACK = require('../../assets/game/piece-back.png');
/** The pictures hold a shadow, so they are wider than the piece drawn in them */
const PICTURE_SCALE = 1.2;
/** Below this size the wood cannot be made out, so flat colours stay sharper */
const SMALLEST_PICTURE = 22;

interface PieceDiscProps {
  piece: Piece;
  color: FactionColor;
  size: number;
  faceUp?: boolean;
  /** Cheat mode: show on the back what the piece is */
  isPeeked?: boolean;
}

export const PieceDisc: React.FC<PieceDiscProps> = ({
  piece,
  color,
  size,
  faceUp = piece.isRevealed,
  isPeeked = false,
}) => {
  const isPainted = useSideMarks() && color === 'green';
  const ink = FACTION_INK[color];
  const onFace = isPainted ? COLORS.accentText : ink;
  const round = { width: size, height: size, borderRadius: size / 2 };
  const inner = size * 0.8;
  const chip = { width: size * 0.58, height: size * 0.58, borderRadius: size * 0.29 };
  const hasPicture = size >= SMALLEST_PICTURE;

  if (!faceUp) {
    return (
      <View style={[styles.disc, round, styles.back]}>
        {hasPicture && <Picture source={BACK} size={size} />}
        {isPeeked && (
          <View testID={`peek-${piece.id}`} style={[styles.chip, chip]}>
            <Text
              allowFontScaling={false}
              style={[styles.glyph, { color: ink, fontSize: size * 0.4, lineHeight: size * 0.52 }]}
            >
              {getPieceGlyph(piece)}
            </Text>
          </View>
        )}
      </View>
    );
  }

  return (
    <View
      style={[styles.disc, round, styles.face, !hasPicture && { borderColor: ink, borderWidth: 1 }]}
    >
      {hasPicture && <Picture source={FACE} size={size} />}
      <View
        style={[
          styles.faceRing,
          {
            width: inner,
            height: inner,
            borderRadius: inner / 2,
            borderColor: ink,
            borderWidth: hasPicture ? Math.max(1.5, size * 0.035) : 0,
          },
          isPainted && { backgroundColor: ink, opacity: 1 },
        ]}
      />
      <Text
        allowFontScaling={false}
        style={[
          styles.glyph,
          hasPicture && !isPainted && styles.carved,
          { color: onFace, fontSize: size * 0.54, lineHeight: size * 0.7, width: size },
        ]}
      >
        {getPieceGlyph(piece)}
      </Text>
    </View>
  );
};

interface SampleDiscProps {
  type: PieceType;
  color: FactionColor;
  size: number;
  /** Left out for a face-down piece */
  glyph?: string;
}

/** A piece that belongs to no game, for pictures in the menu and dialogs */
export const SampleDisc: React.FC<SampleDiscProps> = ({ type, color, size, glyph }) => (
  <PieceDisc
    piece={{ id: type, type, factionId: '', isRevealed: !!glyph, isDead: false, glyph }}
    color={color}
    size={size}
  />
);

const Picture: React.FC<{ source: ImageSourcePropType; size: number }> = ({ source, size }) => {
  const width = size * PICTURE_SCALE;
  const edge = (size - width) / 2;
  return (
    <Image
      source={source}
      fadeDuration={0}
      style={[styles.picture, { left: edge, top: edge, width, height: width }]}
    />
  );
};

const styles = StyleSheet.create({
  disc: { alignItems: 'center', justifyContent: 'center' },
  face: { backgroundColor: COLORS.pieceFace },
  faceRing: { position: 'absolute', borderWidth: 0, opacity: 0.75 },
  back: { backgroundColor: COLORS.pieceBack },
  /** Small, so the dark wood around it still says face down */
  chip: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#E3C08C' },
  picture: { position: 'absolute' },
  /** A light lower edge makes the character look cut into the wood */
  carved: {
    textShadowColor: 'rgba(255, 255, 255, 0.9)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 0.5,
  },
  glyph: { fontWeight: 'bold', textAlign: 'center', includeFontPadding: false },
});
