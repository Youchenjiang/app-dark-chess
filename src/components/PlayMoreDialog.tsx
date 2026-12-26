/**
 * PlayMoreDialog - What few people change about a game that plugs in: its board, and the record
 */

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { GameVariant } from '../games/types';
import { COLORS, MAX_FONT_SCALE, MAX_READING_SCALE, ONE_LINE } from '../ui/theme';
import { Button } from './Button';
import { Dialog } from './Dialog';

const PICTURE = 92;

interface PlayMoreDialogProps {
  variants: GameVariant[];
  /** Id of the chosen one */
  variant: string;
  onChoose: (id: string) => void;
  /** The record in words, for somebody alone against computers */
  record?: string;
  onClose: () => void;
}

export const PlayMoreDialog: React.FC<PlayMoreDialogProps> = ({
  variants,
  variant,
  onChoose,
  record,
  onClose,
}) => (
  <Dialog
    title="更多"
    onClose={onClose}
    footer={<Button kind="primary" label="完成" onPress={onClose} />}
  >
    <View accessibilityRole="radiogroup" accessibilityLabel="棋盤" style={styles.boards}>
      {variants.map(({ id, name, note, Picture }) => {
        const isChosen = id === variant;
        return (
          <Pressable
            key={id}
            testID={`variant-${id}`}
            accessibilityRole="radio"
            accessibilityLabel={`棋盤${name}，${note}`}
            accessibilityState={{ checked: isChosen }}
            onPress={() => onChoose(id)}
            style={({ pressed }) => [
              styles.board,
              isChosen && styles.chosen,
              pressed && !isChosen && styles.pressed,
            ]}
          >
            <Picture size={PICTURE} />
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} {...ONE_LINE} style={styles.name}>
              {name}
              <Text style={styles.note}>{`　${note}`}</Text>
            </Text>
          </Pressable>
        );
      })}
    </View>
    {record && (
      <Text maxFontSizeMultiplier={MAX_READING_SCALE} testID="record" style={styles.record}>
        {record}
      </Text>
    )}
  </Dialog>
);

const styles = StyleSheet.create({
  boards: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  board: {
    width: '48%',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 3,
    borderColor: 'transparent',
  },
  chosen: { borderColor: COLORS.accent, backgroundColor: COLORS.background },
  pressed: { backgroundColor: COLORS.pressed },
  name: { fontSize: 18, fontWeight: 'bold', color: COLORS.text },
  note: { fontSize: 15, fontWeight: 'normal', color: COLORS.textMuted },
  record: {
    marginTop: 14,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    color: COLORS.textMuted,
  },
});
