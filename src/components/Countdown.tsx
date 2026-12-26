/**
 * Countdown - Actions left until captures are counted
 */

import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { COLORS, MAX_FONT_SCALE, ONE_LINE } from '../ui/theme';

/** Stands out from here on */
const NEAR = 15;

export const Countdown: React.FC<{ left: number }> = ({ left }) => (
  <Text
    {...ONE_LINE}
    maxFontSizeMultiplier={MAX_FONT_SCALE}
    accessibilityLabel={`再 ${left} 步沒人吃子就結算`}
    style={[styles.count, left <= NEAR && styles.near]}
  >
    {`${left} 步結算`}
  </Text>
);

const styles = StyleSheet.create({
  count: { flex: 1, fontSize: 13, textAlign: 'center', color: COLORS.textMuted },
  near: { fontWeight: 'bold', color: COLORS.warning },
});
