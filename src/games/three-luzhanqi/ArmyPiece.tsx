/**
 * ArmyPiece - One wooden block: its name on the face, or on the back only whose it is
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SideColor } from '../types';
import { COLORS, FACTION_INK } from '../../ui/theme';
import { KIND_NAMES, UNKNOWN } from './pieces';

export const SIDE_COLORS: SideColor[] = ['green', 'red', 'black'];
/** Written on the back, so that nobody has to go by colour alone */
export const SIDE_MARKS = ['綠', '紅', '黑'];

interface ArmyPieceProps {
  side: number;
  /** A question mark shows the back */
  kind: string;
  width: number;
  height: number;
}

export const ArmyPiece: React.FC<ArmyPieceProps> = React.memo(({ side, kind, width, height }) => {
  const ink = FACTION_INK[SIDE_COLORS[side]];
  const block = { width, height, borderRadius: Math.max(3, height * 0.14) };

  if (kind === UNKNOWN) {
    const chip = Math.min(height * 0.72, width * 0.72);
    return (
      <View style={[styles.block, styles.back, block]}>
        <View style={[styles.chip, { width: chip, height: chip, borderRadius: chip / 2 }]}>
          <Text
            allowFontScaling={false}
            style={[styles.text, { color: ink, fontSize: chip * 0.68, lineHeight: chip * 0.94 }]}
          >
            {SIDE_MARKS[side]}
          </Text>
        </View>
      </View>
    );
  }

  const size = Math.min(width * 0.42, height * 0.62);
  return (
    <View style={[styles.block, styles.face, { borderColor: ink }, block]}>
      <Text
        allowFontScaling={false}
        numberOfLines={1}
        style={[styles.text, { color: ink, fontSize: size, lineHeight: size * 1.3, width }]}
      >
        {KIND_NAMES[kind]}
      </Text>
    </View>
  );
});
ArmyPiece.displayName = 'ArmyPiece';

const styles = StyleSheet.create({
  block: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  face: { backgroundColor: COLORS.pieceFace },
  back: { backgroundColor: COLORS.pieceBack, borderColor: '#7E4C1F' },
  chip: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#EBCFA0' },
  text: { fontWeight: 'bold', textAlign: 'center', includeFontPadding: false },
});
