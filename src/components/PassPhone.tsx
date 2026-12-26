/**
 * PassPhone - Covers the board while the phone goes to the next person, who must not see what
 * the last one could
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { FactionColor } from '../core/types';
import { COLORS, FACTION_INK, MAX_READING_SCALE } from '../ui/theme';
import { Button } from './Button';
import { Icon } from './IconButton';

interface PassPhoneProps {
  name: string;
  color: FactionColor | null;
  onTake: () => void;
}

export const PassPhone: React.FC<PassPhoneProps> = ({ name, color, onTake }) => (
  <View testID="pass-phone" style={styles.cover}>
    <Icon name="person" size={72} color={color ? FACTION_INK[color] : COLORS.accent} />
    <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.name}>
      {`換${name}`}
    </Text>
    <Button kind="primary" label="看棋盤" onPress={onTake} style={styles.button} />
  </View>
);

const styles = StyleSheet.create({
  cover: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  name: { fontSize: 28, fontWeight: 'bold', color: COLORS.text },
  button: { minWidth: 200 },
});
