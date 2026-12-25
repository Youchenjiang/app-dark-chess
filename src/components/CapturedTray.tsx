/**
 * CapturedTray - Pieces that have left the board, grouped by side
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Match, PieceType } from '../core/types';
import { factionName } from '../ui/labels';
import { COLORS, MAX_FONT_SCALE } from '../ui/theme';
import { PieceDisc } from './PieceDisc';

const TYPE_ORDER: PieceType[] = ['King', 'Guard', 'Minister', 'Rook', 'Horse', 'Cannon', 'Pawn'];

export const CapturedTray: React.FC<{ match: Match; width: number }> = ({ match, width }) => {
  const lost = Object.values(match.capturedByFaction).flat();
  // Two rows always hold every piece, so the board never shifts as the tray fills
  const size = Math.min(19, Math.floor(width / 16) - 2);

  return (
    <View
      testID="captured-tray"
      accessible
      accessibilityLabel={`被吃掉的棋子：${match.factions
        .map(f => `${factionName(f.color)} ${lost.filter(p => p.factionId === f.id).length} 顆`)
        .join('，')}`}
      style={[styles.tray, { height: size * 2 + 2 }]}
    >
      {lost.length === 0 ? (
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={styles.empty}>
          被吃掉的棋子會放在這裡
        </Text>
      ) : (
        match.factions.flatMap(faction =>
          lost
            .filter(p => p.factionId === faction.id)
            .sort((a, b) => TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type))
            .map(piece => (
              <PieceDisc key={piece.id} piece={piece} color={faction.color} size={size} faceUp />
            ))
        )
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  tray: { flexDirection: 'row', flexWrap: 'wrap', gap: 2, alignContent: 'flex-start' },
  empty: { fontSize: 13, color: COLORS.textMuted },
});
