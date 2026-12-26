/**
 * Emblem - Army chess in one picture: blocks standing on a railway, one of them known
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { EmblemBoard } from '../../components/EmblemBoard';
import { ArmyPiece } from './ArmyPiece';
import { UNKNOWN } from './pieces';

export const Emblem: React.FC<{ size: number }> = ({ size }) => {
  const small = { width: size * 0.32, height: size * 0.27 };
  return (
    <EmblemBoard size={size}>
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
    </EmblemBoard>
  );
};

const styles = StyleSheet.create({
  rail: { position: 'absolute', left: 0, right: 0, backgroundColor: '#5B3516' },
  piece: { position: 'absolute' },
});
