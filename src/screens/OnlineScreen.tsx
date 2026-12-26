/**
 * OnlineScreen - Open a room for phones on the same Wi-Fi, or go into one
 */

import React, { useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeepAwake } from '../components/KeepAwake';
import { Button } from '../components/Button';
import { toRoomNumber } from '../net/roomNumber';
import { useGameStore } from '../store/gameStore';
import { useOnlineStore } from '../store/onlineStore';
import { ONLINE_PROBLEMS } from '../ui/labels';
import { COLORS, MAX_FONT_SCALE, MAX_READING_SCALE, ONE_LINE } from '../ui/theme';

export const OnlineScreen: React.FC<{ onHome: () => void }> = ({ onHome }) => {
  const mode = useGameStore(state => state.currentMode);
  const { stage, address, problem, open, join, leave } = useOnlineStore();
  const [typed, setTyped] = useState('');

  const enter = () => {
    Keyboard.dismiss();
    join(typed);
  };

  return (
    <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
      <KeepAwake />
      <Text
        maxFontSizeMultiplier={MAX_READING_SCALE}
        accessibilityRole="header"
        style={styles.title}
      >
        聯機
      </Text>

      {stage === 'lobby' ? (
        <>
          <Button kind="primary" label="開房" onPress={() => open(mode)} />
          <View style={styles.join}>
            <TextInput
              accessibilityLabel="房號"
              placeholder="房號"
              placeholderTextColor={COLORS.textMuted}
              // Digits, and the dots of a whole address
              keyboardType="decimal-pad"
              maxLength={15}
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              value={typed}
              // Some keyboards write a comma where an address has a dot
              onChangeText={text => setTyped(text.replace(/,/g, '.'))}
              onSubmitEditing={enter}
              style={styles.input}
            />
            <Button label="加入" disabled={typed === ''} onPress={enter} />
          </View>
          <Text
            maxFontSizeMultiplier={MAX_READING_SCALE}
            accessibilityLiveRegion="polite"
            testID="online-note"
            style={[styles.note, problem && styles.problem]}
          >
            {problem ? ONLINE_PROBLEMS[problem] : '連同一個 Wi-Fi'}
          </Text>
          <Button label="選單" onPress={onHome} style={styles.back} />
        </>
      ) : (
        <>
          {address && (
            <View accessible accessibilityLabel={`房號 ${toRoomNumber(address)}`}>
              <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.note}>
                房號
              </Text>
              <Text {...ONE_LINE} maxFontSizeMultiplier={MAX_FONT_SCALE} style={styles.number}>
                {toRoomNumber(address)}
              </Text>
              <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.address}>
                {address}
              </Text>
            </View>
          )}
          <Text
            maxFontSizeMultiplier={MAX_READING_SCALE}
            accessibilityLiveRegion="polite"
            style={styles.note}
          >
            {stage === 'joining' ? '正在找房間…' : stage === 'opening' ? ' ' : '等對手加入…'}
          </Text>
          <Button label="取消" onPress={leave} style={styles.back} />
        </>
      )}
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
    gap: 18,
  },
  title: {
    marginBottom: 10,
    fontSize: 28,
    fontWeight: 'bold',
    textAlign: 'center',
    color: COLORS.text,
  },
  join: { flexDirection: 'row', gap: 10 },
  input: {
    flex: 1,
    minHeight: 50,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.surface,
    fontSize: 20,
    color: COLORS.text,
  },
  note: { fontSize: 16, lineHeight: 24, textAlign: 'center', color: COLORS.textMuted },
  problem: { color: COLORS.warning, fontWeight: 'bold' },
  number: {
    fontSize: 84,
    fontWeight: 'bold',
    textAlign: 'center',
    color: COLORS.accent,
  },
  address: { fontSize: 15, textAlign: 'center', color: COLORS.textMuted },
  back: { marginTop: 10 },
});
