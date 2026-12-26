/**
 * SeatView - Somebody at the table: a round picture with a word under it
 */

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Seat, isComputer } from '../store/seats';
import { LEVEL_NAMES } from '../ui/labels';
import { COLORS, MAX_FONT_SCALE, ONE_LINE } from '../ui/theme';
import { Icon, IconName } from './IconButton';

export function seatName(seat: Seat): string {
  if (isComputer(seat)) return LEVEL_NAMES[seat];
  return { you: '你', friend: '朋友', guest: '別支手機', empty: '空位' }[seat];
}
/** Read out without the picture */
export const spokenSeatName = (seat: Seat): string =>
  `${isComputer(seat) ? '電腦' : ''}${seatName(seat)}`;

export const seatIcon = (seat: Seat): IconName =>
  isComputer(seat) ? 'robot' : seat === 'empty' ? 'plus' : 'person';

interface SeatViewProps {
  seat: Seat;
  /** Where it is, read out before who sits there */
  place?: string;
  /** Left out for a seat that cannot change */
  onPress?: () => void;
}

export const SeatView: React.FC<SeatViewProps> = ({ seat, place = '', onPress }) => {
  const isOwn = seat === 'you';
  const isEmpty = seat === 'empty';
  return (
    <Pressable
      accessible
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${place}${spokenSeatName(seat)}`}
      disabled={!onPress || undefined}
      onPress={onPress}
      style={({ pressed }) => [styles.seat, pressed && styles.pressed]}
    >
      <View style={[styles.circle, isOwn && styles.own, isEmpty && styles.empty]}>
        <Icon
          name={seatIcon(seat)}
          size={isEmpty ? 28 : 42}
          color={isOwn ? COLORS.accentText : isEmpty ? COLORS.textMuted : COLORS.accent}
        />
      </View>
      <View style={styles.label}>
        <Text {...ONE_LINE} maxFontSizeMultiplier={MAX_FONT_SCALE} style={styles.name}>
          {seatName(seat)}
        </Text>
        {onPress && <Icon name="down" size={14} />}
      </View>
    </Pressable>
  );
};

export const SEAT_WIDTH = 92;
const CIRCLE = 76;

const styles = StyleSheet.create({
  seat: { alignItems: 'center', width: SEAT_WIDTH, gap: 6 },
  pressed: { opacity: 0.6 },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: CIRCLE / 2,
    borderWidth: 2,
    borderColor: COLORS.line,
    backgroundColor: COLORS.surface,
  },
  own: { borderColor: COLORS.accent, backgroundColor: COLORS.accent },
  empty: { borderStyle: 'dashed', borderColor: COLORS.textMuted, backgroundColor: 'transparent' },
  label: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  name: { flexShrink: 1, fontSize: 16, fontWeight: 'bold', color: COLORS.text },
});
