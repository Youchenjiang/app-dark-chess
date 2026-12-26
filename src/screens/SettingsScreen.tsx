/**
 * SettingsScreen - Sound, vibration and pace; what a game is played with is on the setup page
 */

import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { version } from '../../version.json';
import { Button } from '../components/Button';
import { ChoiceRow, SWITCH } from '../components/ChoiceRow';
import { NewsDialog } from '../components/NewsDialog';
import { useGameStore } from '../store/gameStore';
import { playSound } from '../ui/sounds';
import { COLORS, MAX_READING_SCALE } from '../ui/theme';

export const SettingsScreen: React.FC<{ onHome: () => void }> = ({ onHome }) => {
  const { sounds, setSounds, vibrates, setVibrates, pace, setPace } = useGameStore();
  const [showNews, setShowNews] = useState(false);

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
        onChange={value => {
          setSounds(value === 'on');
          if (value === 'on') playSound('move'); // Lets people check how loud it is
        }}
        choices={SWITCH}
      />
      <ChoiceRow
        label="震動"
        value={vibrates ? 'on' : 'off'}
        onChange={value => setVibrates(value === 'on')}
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
      <Button kind="primary" label="完成" onPress={onHome} style={styles.back} />
      <Pressable
        accessibilityRole="button"
        accessibilityHint="看這版更新了什麼"
        onPress={() => setShowNews(true)}
        style={({ pressed }) => [styles.version, pressed && styles.pressed]}
      >
        <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.versionText}>
          {`三人成棋 ${version}`}
        </Text>
      </Pressable>
      {showNews && <NewsDialog onClose={() => setShowNews(false)} />}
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
  back: { marginTop: 10 },
  version: { alignSelf: 'center', padding: 12, borderRadius: 12 },
  pressed: { backgroundColor: COLORS.pressed },
  versionText: { fontSize: 14, color: COLORS.textMuted },
});
