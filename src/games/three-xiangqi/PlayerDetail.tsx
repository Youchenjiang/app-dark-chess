/**
 * PlayerDetail - What one side has captured, and what it has lost
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, MAX_READING_SCALE } from '../../ui/theme';
import { Disc } from './Disc';
import { XiangqiState, ownerOf } from './engine';

export const PlayerDetail: React.FC<{ state: XiangqiState; player: number }> = ({
  state: { taken },
  player,
}) => {
  const groups = [
    { label: '吃了', cells: taken[player] },
    { label: '被吃', cells: taken.flat().filter(cell => ownerOf(cell) === player) },
  ];
  return (
    <View style={styles.groups}>
      {groups.map(({ label, cells }) => (
        <View key={label} style={styles.group}>
          <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.label}>
            {`${label} ${cells.length}`}
          </Text>
          <View style={styles.pieces}>
            {[...cells]
              .sort((a, b) => a - b)
              .map((cell, i) => (
                <Disc key={i} cell={cell} size={36} />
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
  pieces: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
