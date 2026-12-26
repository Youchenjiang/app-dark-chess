/**
 * RoomSeats - The phones of a room that has not begun: who is there, and who is still missing
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { SeatState } from '../net/room';
import { useOnlineStore } from '../store/onlineStore';
import { COLORS, MAX_FONT_SCALE, ONE_LINE } from '../ui/theme';
import { Icon } from './IconButton';

const NAMES: Record<SeatState, string> = { open: '還沒來', here: '到了', away: '斷線了' };

export const RoomSeats: React.FC = () => {
  const { seats, phone } = useOnlineStore();
  return (
    <View style={styles.row} accessibilityLiveRegion="polite">
      {seats.map((state, i) => {
        const isOwn = i === phone;
        const isMissing = state !== 'here';
        const color = isOwn ? COLORS.accentText : isMissing ? COLORS.textMuted : COLORS.accent;
        return (
          <View key={i} accessible style={styles.seat}>
            <View style={[styles.circle, isOwn && styles.own, isMissing && styles.missing]}>
              <Icon name={state === 'open' ? 'plus' : 'person'} size={30} color={color} />
            </View>
            <Text
              {...ONE_LINE}
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              style={[styles.name, isMissing && styles.missingName]}
            >
              {isOwn ? '你' : NAMES[state]}
            </Text>
          </View>
        );
      })}
    </View>
  );
};

const CIRCLE = 60;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', gap: 16 },
  seat: { width: 76, alignItems: 'center', gap: 6 },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: CIRCLE / 2,
    borderWidth: 2,
    borderColor: COLORS.accent,
    backgroundColor: COLORS.surface,
  },
  own: { backgroundColor: COLORS.accent },
  missing: {
    borderStyle: 'dashed',
    borderColor: COLORS.textMuted,
    backgroundColor: 'transparent',
  },
  name: { fontSize: 16, fontWeight: 'bold', color: COLORS.text },
  missingName: { color: COLORS.textMuted },
});
