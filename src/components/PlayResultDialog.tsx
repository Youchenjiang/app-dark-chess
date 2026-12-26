/**
 * PlayResultDialog - Who won a game that plugs in, why, and what to do next
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { AnyGame } from '../games';
import { factionName } from '../ui/labels';
import { COLORS, FACTION_INK, MAX_READING_SCALE } from '../ui/theme';
import { Button } from './Button';
import { Dialog } from './Dialog';

interface PlayResultDialogProps {
  game: AnyGame;
  state: unknown;
  playerNames: string[];
  /** Left out when there is nobody to play again with */
  onRematch?: () => void;
  /** Asked for another game, which starts once the others want it too */
  isWaiting?: boolean;
  onHome: () => void;
  onViewBoard: () => void;
}

export const PlayResultDialog: React.FC<PlayResultDialogProps> = ({
  game,
  state,
  playerNames,
  onRematch,
  isWaiting = false,
  onHome,
  onViewBoard,
}) => {
  const result = game.engine.result(state);
  if (!result) return null;
  const { winner, reason } = result;

  return (
    <Dialog
      title={winner === null ? '和棋' : `${playerNames[winner]}贏了！`}
      onClose={onViewBoard}
      footer={
        <>
          {onRematch && (
            <Button
              kind="primary"
              label={isWaiting ? '等對手…' : '再來一局'}
              disabled={isWaiting}
              onPress={onRematch}
            />
          )}
          <Button label="回顧" onPress={onViewBoard} />
          <Button label="選單" onPress={onHome} />
        </>
      }
    >
      <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.reason}>
        {reason}
      </Text>
      {playerNames.map((name, player) => {
        const { color, text } = game.describePlayer(state, player);
        return (
          <View key={player} style={styles.row}>
            <Text
              maxFontSizeMultiplier={MAX_READING_SCALE}
              style={[styles.side, color && { color: FACTION_INK[color] }]}
            >
              {color ? factionName(color) : ''}
            </Text>
            <Text maxFontSizeMultiplier={MAX_READING_SCALE} numberOfLines={1} style={styles.name}>
              {name}
            </Text>
            <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.stat}>
              {game.engine.isOut(state, player) ? '出局' : text}
            </Text>
          </View>
        );
      })}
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
  side: { minWidth: 56, fontSize: 17, fontWeight: 'bold', color: COLORS.text },
  name: { flex: 1, marginHorizontal: 4, fontSize: 16, color: COLORS.text },
  stat: { fontSize: 15, color: COLORS.text },
});
