/**
 * ResultDialog - Who won, why, and what to do next
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Match } from '../core/types';
import { END_REASONS, countPieces, factionName, findPlayerByFaction } from '../ui/labels';
import { COLORS, FACTION_INK, MAX_READING_SCALE } from '../ui/theme';
import { Button } from './Button';
import { Dialog } from './Dialog';

interface ResultDialogProps {
  match: Match;
  playerNames: string[];
  onRematch: () => void;
  onHome: () => void;
  onViewBoard: () => void;
}

export const ResultDialog: React.FC<ResultDialogProps> = ({
  match,
  playerNames,
  onRematch,
  onHome,
  onViewBoard,
}) => {
  const nameOf = (factionId: string) =>
    playerNames[findPlayerByFaction(match, factionId)] ?? '沒有人';
  const title = match.winner ? `${nameOf(match.winner)}贏了！` : '這局和棋';

  return (
    <Dialog
      title={title}
      onClose={onViewBoard}
      footer={
        <>
          <Button kind="primary" label="再來一局" onPress={onRematch} />
          <Button label="回顧這一局" onPress={onViewBoard} />
          <Button label="回主選單" onPress={onHome} />
        </>
      }
    >
      <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.reason}>
        {`${END_REASONS[match.endReason ?? 'draw']}，共 ${match.turnCount ?? 0} 步`}
      </Text>
      {match.factions.map(faction => (
        <View key={faction.id} style={styles.row}>
          <Text
            maxFontSizeMultiplier={MAX_READING_SCALE}
            style={[styles.side, { color: FACTION_INK[faction.color] }]}
          >
            {factionName(faction.color)}
          </Text>
          <Text maxFontSizeMultiplier={MAX_READING_SCALE} numberOfLines={1} style={styles.name}>
            {nameOf(faction.id)}
          </Text>
          <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.stat}>
            {`吃 ${match.capturedByFaction[faction.id].length}・剩 ${countPieces(match, faction.id)}`}
          </Text>
        </View>
      ))}
    </Dialog>
  );
};

const styles = StyleSheet.create({
  reason: { fontSize: 16, color: COLORS.textMuted, textAlign: 'center', marginBottom: 12 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
  },
  side: { minWidth: 56, fontSize: 17, fontWeight: 'bold' },
  name: { flex: 1, marginHorizontal: 4, fontSize: 16, color: COLORS.text },
  stat: { fontSize: 15, color: COLORS.text },
});
