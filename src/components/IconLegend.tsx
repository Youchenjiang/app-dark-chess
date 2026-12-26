/**
 * IconLegend - What the pictures above the board do
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, MAX_FONT_SCALE, ONE_LINE } from '../ui/theme';
import { Icon, IconName } from './IconButton';

const ICON_NAMES: [IconName, string][] = [
  ['home', '選單'],
  ['restart', '重來'],
  ['undo', '悔棋'],
  ['bulb', '提示'],
];

export const IconLegend: React.FC = () => (
  <View style={styles.icons}>
    {ICON_NAMES.map(([icon, name]) => (
      <View key={icon} style={styles.icon}>
        <Icon name={icon} size={22} />
        <Text {...ONE_LINE} maxFontSizeMultiplier={MAX_FONT_SCALE} style={styles.iconName}>
          {name}
        </Text>
      </View>
    ))}
  </View>
);

const styles = StyleSheet.create({
  icons: { flexDirection: 'row' },
  icon: { flex: 1, alignItems: 'center', gap: 2 },
  iconName: { fontSize: 13, color: COLORS.textMuted },
});
