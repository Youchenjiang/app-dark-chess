/**
 * Emblem - Army chess in one picture: blocks standing on a railway, one of them known
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { COLORS } from '../../ui/theme';
import { ArmyPiece } from './ArmyPiece';
import { UNKNOWN } from './pieces';

export const Emblem: React.FC<{ size: number }> = ({ size }) => {
  const small = { width: size * 0.32, height: size * 0.27 };
  return (
    <View
      style={[
        styles.board,
        { width: size, height: size, borderRadius: size * 0.18, borderWidth: size * 0.05 },
      ]}
    >
      <View style={[styles.rail, { top: size * 0.21, height: size * 0.05 }]} />
      <View style={[styles.piece, { left: size * 0.08, top: size * 0.1 }]}>
        <ArmyPiece side={2} kind={UNKNOWN} {...small} />
      </View>
      <View style={[styles.piece, { left: size * 0.5, top: size * 0.1 }]}>
        <ArmyPiece side={1} kind={UNKNOWN} {...small} />
      </View>
      <View style={[styles.piece, { left: size * 0.12, top: size * 0.45 }]}>
        <ArmyPiece side={0} kind="1" width={size * 0.66} height={size * 0.38} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  board: { backgroundColor: COLORS.board, borderColor: COLORS.boardFrame, overflow: 'hidden' },
  rail: { position: 'absolute', left: 0, right: 0, backgroundColor: '#5B3516' },
  piece: { position: 'absolute' },
});
