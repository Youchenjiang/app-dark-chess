/**
 * Countdown - Actions left until captures are counted; a press says what that is about
 */

import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { COLORS, MAX_FONT_SCALE, ONE_LINE } from '../ui/theme';

interface CountdownProps {
  left: number;
  isNear: boolean;
  onPress: () => void;
}

export const Countdown: React.FC<CountdownProps> = ({ left, isNear, onPress }) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={`再 ${left} 步沒人吃子就結算`}
    onPress={onPress}
    style={styles.area}
  >
    <Text
      {...ONE_LINE}
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      style={[styles.text, isNear && styles.near]}
    >
      {`再 ${left} 步結算`}
    </Text>
  </Pressable>
);

const styles = StyleSheet.create({
  area: { flex: 1, minHeight: 44, justifyContent: 'center' },
  text: { fontSize: 13, textAlign: 'center', color: COLORS.textMuted },
  near: { fontWeight: 'bold', color: COLORS.warning },
});
