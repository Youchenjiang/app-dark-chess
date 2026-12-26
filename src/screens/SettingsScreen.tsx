/**
 * SettingsScreen - Sound, vibration and pace; what a game is played with is on the menu
 */

import React from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { Button } from '../components/Button';
import { ChoiceRow } from '../components/ChoiceRow';
import { Pace, useGameStore } from '../store/gameStore';
import { playSound } from '../ui/sounds';
import { COLORS, MAX_READING_SCALE } from '../ui/theme';

type Switch = 'off' | 'on';
const SWITCH: { value: Switch; label: string }[] = [
  { value: 'off', label: '關' },
  { value: 'on', label: '開' },
];

const PACE_NOTES: Record<Pace, string> = {
  slow: '電腦會多等一下，看得比較清楚',
  normal: '電腦走棋前會停一下',
  fast: '電腦幾乎馬上就走',
};

export const SettingsScreen: React.FC<{ onHome: () => void }> = ({ onHome }) => {
  const { sounds, setSounds, vibrates, setVibrates, pace, setPace } = useGameStore();

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <Text
        maxFontSizeMultiplier={MAX_READING_SCALE}
        accessibilityRole="header"
        style={styles.title}
      >
        設定
      </Text>
      <ChoiceRow
        label="音效"
        value={sounds ? 'on' : 'off'}
        onChange={(value: Switch) => {
          setSounds(value === 'on');
          if (value === 'on') playSound('move'); // Lets people check how loud it is
        }}
        choices={SWITCH}
      />
      <ChoiceRow
        label="震動"
        value={vibrates ? 'on' : 'off'}
        onChange={(value: Switch) => setVibrates(value === 'on')}
        choices={SWITCH}
      />
      <ChoiceRow
        label="電腦速度"
        value={pace}
        onChange={setPace}
        choices={[
          { value: 'slow', label: '慢' },
          { value: 'normal', label: '普通' },
          { value: 'fast', label: '快' },
        ]}
      />
      <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.note}>
        {PACE_NOTES[pace]}
      </Text>
      <Button kind="primary" label="回主選單" onPress={onHome} style={styles.back} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  screen: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    paddingHorizontal: 24,
    paddingVertical: 28,
    gap: 14,
  },
  title: {
    marginBottom: 10,
    fontSize: 32,
    fontWeight: 'bold',
    textAlign: 'center',
    color: COLORS.text,
  },
  note: { fontSize: 15, textAlign: 'center', color: COLORS.textMuted },
  back: { marginTop: 10 },
});
