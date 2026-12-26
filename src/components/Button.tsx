/**
 * Button - Text button in the app's two weights
 */

import React from 'react';
import { Pressable, StyleProp, StyleSheet, Text, ViewStyle } from 'react-native';
import { COLORS, MAX_FONT_SCALE, ONE_LINE } from '../ui/theme';

interface ButtonProps {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'quiet';
  disabled?: boolean;
  /** Say why it is disabled; without this a disabled button ignores presses */
  onDisabledPress?: () => void;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

export const Button: React.FC<ButtonProps> = ({
  label,
  onPress,
  kind = 'quiet',
  disabled = false,
  onDisabledPress,
  compact = false,
  style,
}) => (
  <Pressable
    accessibilityRole="button"
    accessibilityState={{ disabled }}
    // Left out rather than false, which would overwrite the state read out above
    disabled={(disabled && !onDisabledPress) || undefined}
    onPress={disabled ? onDisabledPress : onPress}
    hitSlop={compact ? 6 : 0}
    style={({ pressed }) => [
      styles.base,
      compact && styles.compact,
      kind === 'primary' ? styles.primary : styles.quiet,
      disabled && styles.disabled,
      pressed && styles.pressed,
      style,
    ]}
  >
    <Text
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      {...(compact ? ONE_LINE : null)}
      style={[
        styles.label,
        compact && styles.compactLabel,
        kind === 'primary' && styles.primaryLabel,
      ]}
    >
      {label}
    </Text>
  </Pressable>
);

const styles = StyleSheet.create({
  base: {
    minHeight: 50,
    paddingHorizontal: 20,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  /** Five of these fit side by side on a 320 dp wide phone at the largest text size */
  compact: { minHeight: 38, minWidth: 54, paddingHorizontal: 6, borderRadius: 10, flexShrink: 1 },
  primary: { backgroundColor: COLORS.accent, borderColor: COLORS.accent },
  quiet: { backgroundColor: COLORS.surface, borderColor: COLORS.line },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.7 },
  label: { fontSize: 17, fontWeight: 'bold', color: COLORS.text },
  compactLabel: { fontSize: 15 },
  primaryLabel: { color: COLORS.accentText },
});
