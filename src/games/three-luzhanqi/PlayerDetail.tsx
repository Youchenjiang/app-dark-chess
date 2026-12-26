/**
 * PlayerDetail - What one side has taken and lost. Lost pieces keep their secret, except the own.
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, MAX_READING_SCALE } from '../../ui/theme';
import { ArmyPiece } from './ArmyPiece';
import { ArmyState, kindOf, sideOf } from './engine';
import { KINDS, UNKNOWN } from './pieces';

const ORDER = KINDS + UNKNOWN;

export const PlayerDetail: React.FC<{ state: ArmyState; player: number }> = ({ state, player }) => {
  const taken = state.clashes.flatMap(([attacker, defender, outcome]) => {
    if (sideOf(attacker) === player && outcome !== 'defender') return [defender];
    if (sideOf(defender) === player && outcome !== 'attacker') return [attacker];
    return [];
  });
  const lost = state.clashes.flatMap(([attacker, defender, outcome]) =>
    [
      ...(outcome !== 'attacker' ? [attacker] : []),
      ...(outcome !== 'defender' ? [defender] : []),
    ].filter(piece => sideOf(piece) === player)
  );
  const order = (piece: number) =>
    sideOf(piece) * ORDER.length + ORDER.indexOf(kindOf(state, piece));

  return (
    <View style={styles.groups}>
      {[
        { label: '吃了', pieces: taken },
        { label: '被吃', pieces: lost },
      ].map(({ label, pieces }) => (
        <View key={label} style={styles.group}>
          <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.label}>
            {`${label} ${pieces.length}`}
          </Text>
          <View style={styles.pieces}>
            {[...pieces]
              .sort((a, b) => order(a) - order(b))
              .map(piece => (
                <ArmyPiece
                  key={piece}
                  side={sideOf(piece)}
                  kind={kindOf(state, piece)}
                  width={42}
                  height={34}
                />
              ))}
          </View>
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  groups: { gap: 16 },
  group: { gap: 8 },
  label: { fontSize: 16, fontWeight: 'bold', color: COLORS.textMuted },
  pieces: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
});
