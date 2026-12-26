/**
 * CheatDialog - Cheat mode: side, place in the order, and who sees the face-down pieces
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { FactionColor, GameMode } from '../core/types';
import { Cheat, SIDE_COLORS, fitCheat } from '../store/gameStore';
import { ORDER_NAMES, factionName } from '../ui/labels';
import { COLORS, MAX_READING_SCALE } from '../ui/theme';
import { Button } from './Button';
import { ChoiceRow, SWITCH } from './ChoiceRow';
import { Dialog } from './Dialog';

interface CheatDialogProps {
  mode: GameMode;
  cheat: Cheat;
  onChange: (cheat: Cheat) => void;
  onClose: () => void;
}

export const CheatDialog: React.FC<CheatDialogProps> = ({ mode, cheat, onChange, onClose }) => {
  const { color, order } = fitCheat(cheat, mode);

  return (
    <Dialog
      title="作弊模式"
      onClose={onClose}
      footer={<Button kind="primary" label="選好了" onPress={onClose} />}
    >
      <View style={styles.rows}>
        <ChoiceRow<FactionColor | 'any'>
          label="陣營"
          value={color ?? 'any'}
          onChange={value => onChange({ ...cheat, color: value === 'any' ? null : value, order })}
          choices={[
            { value: 'any', label: '不選' },
            ...SIDE_COLORS[mode.id].map(side => ({
              value: side,
              label: factionName(side).charAt(0),
            })),
          ]}
        />
        <ChoiceRow
          label="順序"
          value={String(order)}
          onChange={value => onChange({ ...cheat, color, order: Number(value) })}
          choices={ORDER_NAMES.slice(0, mode.playerCount).map((label, i) => ({
            value: String(i),
            label,
          }))}
        />
        <ChoiceRow
          label="你偷看暗棋"
          value={cheat.peeks ? 'on' : 'off'}
          onChange={value => onChange({ ...cheat, peeks: value === 'on' })}
          choices={SWITCH}
        />
        <ChoiceRow
          label="電腦偷看暗棋"
          value={cheat.computerPeeks ? 'on' : 'off'}
          onChange={value => onChange({ ...cheat, computerPeeks: value === 'on' })}
          choices={SWITCH}
        />
      </View>
      <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.text}>
        {color === null
          ? '陣營不選，就照平常，翻到哪一方就是哪一方。'
          : `你一開始就是${factionName(color)}，其他陣營隨機分給電腦。`}
        作弊的局不計戰績。
      </Text>
    </Dialog>
  );
};

const styles = StyleSheet.create({
  rows: { gap: 10 },
  text: { marginTop: 14, fontSize: 15, lineHeight: 23, color: COLORS.textMuted },
});
