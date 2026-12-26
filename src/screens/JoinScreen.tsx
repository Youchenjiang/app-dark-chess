/**
 * JoinScreen - Type the number shown on the other phone
 */

import React, { useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button } from '../components/Button';
import { IconButton } from '../components/IconButton';
import { useOnlineStore } from '../store/onlineStore';
import { ONLINE_PROBLEMS } from '../ui/labels';
import { COLORS, MAX_FONT_SCALE, MAX_READING_SCALE } from '../ui/theme';

export const JoinScreen: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const { stage, problem, join } = useOnlineStore();
  const [typed, setTyped] = useState('');
  const isBusy = stage !== 'lobby';

  const enter = () => {
    if (typed === '' || isBusy) return;
    Keyboard.dismiss();
    join(typed);
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <IconButton icon="previous" label="選單" onPress={onBack} />
      </View>
      {/* High up, so that the keyboard covers nothing */}
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          accessibilityRole="header"
          style={styles.title}
        >
          房號
        </Text>
        <TextInput
          accessibilityLabel="房號"
          autoFocus
          // Digits, and the dots of a whole address
          keyboardType="decimal-pad"
          maxLength={15}
          maxFontSizeMultiplier={1}
          value={typed}
          // Some keyboards write a comma where an address has a dot
          onChangeText={text => setTyped(text.replace(/,/g, '.'))}
          onSubmitEditing={enter}
          style={[styles.input, typed.length > 5 && styles.long]}
        />
        <Button
          kind="primary"
          label={isBusy ? '正在找房間…' : '加入'}
          disabled={typed === '' || isBusy}
          onPress={enter}
        />
        <Text
          maxFontSizeMultiplier={MAX_READING_SCALE}
          accessibilityLiveRegion="polite"
          style={[styles.note, problem && styles.problem]}
        >
          {problem ? ONLINE_PROBLEMS[problem] : '兩支手機連同一個 Wi-Fi'}
        </Text>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center' },
  header: { flexDirection: 'row', paddingHorizontal: 10, paddingTop: 6 },
  content: { paddingHorizontal: 28, paddingTop: 12, paddingBottom: 28, gap: 18 },
  title: { fontSize: 24, fontWeight: 'bold', textAlign: 'center', color: COLORS.text },
  input: {
    height: 88,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.surface,
    fontSize: 48,
    fontWeight: 'bold',
    textAlign: 'center',
    color: COLORS.accent,
  },
  long: { fontSize: 28 },
  note: { fontSize: 16, lineHeight: 24, textAlign: 'center', color: COLORS.textMuted },
  problem: { color: COLORS.warning, fontWeight: 'bold' },
});
