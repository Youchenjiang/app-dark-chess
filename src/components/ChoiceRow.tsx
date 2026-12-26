/**
 * ChoiceRow - Pick one of a few short options
 */

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, MAX_FONT_SCALE } from '../ui/theme';

interface ChoiceRowProps<T extends string> {
  label: string;
  value: T;
  choices: { value: T; label: string }[];
  onChange: (value: T) => void;
}

/** Choices for something that is on or off */
export const SWITCH: { value: 'off' | 'on'; label: string }[] = [
  { value: 'off', label: '關' },
  { value: 'on', label: '開' },
];

export function ChoiceRow<T extends string>({
  label,
  value,
  choices,
  onChange,
}: ChoiceRowProps<T>): React.ReactElement {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.row}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={styles.label}>
        {label}
      </Text>
      <View style={styles.choices}>
        {choices.map(choice => {
          const isChosen = choice.value === value;
          return (
            <Pressable
              key={choice.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: isChosen }}
              onPress={() => onChange(choice.value)}
              style={[styles.choice, isChosen && styles.chosen]}
            >
              <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                numberOfLines={1}
                style={[styles.text, isChosen && styles.chosenText]}
              >
                {choice.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  label: { minWidth: 48, marginRight: 8, fontSize: 16, color: COLORS.textMuted },
  choices: { flex: 1, flexDirection: 'row', gap: 8 },
  choice: {
    flexGrow: 1,
    flexShrink: 1,
    minHeight: 46,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.surface,
  },
  chosen: { borderColor: COLORS.accent, backgroundColor: COLORS.accent },
  text: { fontSize: 16, color: COLORS.text },
  chosenText: { color: COLORS.accentText, fontWeight: 'bold' },
});
