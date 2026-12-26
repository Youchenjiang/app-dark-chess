/**
 * SeatDialog - Who sits here? One press answers and closes it
 */

import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { canPlayOnline } from '../store/onlineStore';
import { LEVELS, Seat } from '../store/seats';
import { COLORS, MAX_FONT_SCALE, ONE_LINE } from '../ui/theme';
import { Icon } from './IconButton';
import { seatIcon, seatName, spokenSeatName } from './SeatView';

interface SeatDialogProps {
  seat: Seat;
  /** Whether the game can be played without anyone here */
  canBeEmpty: boolean;
  /** Whether somebody on another phone can sit here */
  canBeApart: boolean;
  onChoose: (seat: Seat) => void;
  onClose: () => void;
}

export const SeatDialog: React.FC<SeatDialogProps> = ({
  seat,
  canBeEmpty,
  canBeApart,
  onChoose,
  onClose,
}) => {
  const choices: Seat[] = [...LEVELS, 'friend'];
  if (canBeApart && canPlayOnline) choices.push('guest');
  if (canBeEmpty) choices.push('empty');
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.backdrop}>
        {/* Beside the card, a press closes it and nothing changes */}
        <Pressable accessibilityLabel="關閉" onPress={onClose} style={StyleSheet.absoluteFill} />
        <View accessibilityRole="radiogroup" accessibilityLabel="誰坐這裡" style={styles.card}>
          {choices.map(choice => {
            const isChosen = choice === seat;
            const color = isChosen ? COLORS.accentText : COLORS.accent;
            return (
              <Pressable
                key={choice}
                accessibilityRole="radio"
                accessibilityLabel={spokenSeatName(choice)}
                accessibilityState={{ checked: isChosen }}
                onPress={() => onChoose(choice)}
                style={({ pressed }) => [
                  styles.choice,
                  isChosen && styles.chosen,
                  pressed && styles.pressed,
                ]}
              >
                <Icon name={seatIcon(choice)} size={36} color={color} />
                <Text
                  {...ONE_LINE}
                  maxFontSizeMultiplier={MAX_FONT_SCALE}
                  style={[styles.name, isChosen && styles.chosenName]}
                >
                  {seatName(choice)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 10,
    backgroundColor: 'rgba(38, 26, 14, 0.6)',
  },
  card: {
    // Three in a row, then the rest
    width: 300,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    padding: 12,
    gap: 8,
    borderRadius: 16,
    backgroundColor: COLORS.surface,
  },
  choice: {
    width: 86,
    height: 88,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 14,
    backgroundColor: COLORS.background,
  },
  chosen: { backgroundColor: COLORS.accent },
  pressed: { opacity: 0.6 },
  name: { fontSize: 16, fontWeight: 'bold', color: COLORS.text },
  chosenName: { color: COLORS.accentText },
});
