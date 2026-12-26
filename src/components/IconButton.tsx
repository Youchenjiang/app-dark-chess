/**
 * IconButton - A picture to press, with its name for screen readers and for a long press
 */

import React from 'react';
import { Image, Pressable, StyleSheet } from 'react-native';
import { COLORS } from '../ui/theme';

/** Drawn in black, coloured here */
export const ICONS = {
  home: require('../../assets/icons/home.png'),
  restart: require('../../assets/icons/restart.png'),
  undo: require('../../assets/icons/undo.png'),
  bulb: require('../../assets/icons/bulb.png'),
  help: require('../../assets/icons/help.png'),
  gear: require('../../assets/icons/gear.png'),
  history: require('../../assets/icons/history.png'),
  close: require('../../assets/icons/close.png'),
  first: require('../../assets/icons/first.png'),
  previous: require('../../assets/icons/previous.png'),
  next: require('../../assets/icons/next.png'),
  play: require('../../assets/icons/play.png'),
  pause: require('../../assets/icons/pause.png'),
  person: require('../../assets/icons/person.png'),
  robot: require('../../assets/icons/robot.png'),
  plus: require('../../assets/icons/plus.png'),
  down: require('../../assets/icons/down.png'),
};
export type IconName = keyof typeof ICONS;

/** Five fit beside each other with room to spare on a 320 dp wide phone */
export const ICON_BUTTON_SIZE = 44;

interface IconButtonProps {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** Say why it is disabled; without this a disabled button ignores presses */
  onDisabledPress?: () => void;
  /** Told the name after a long press */
  onName?: (label: string) => void;
}

export const Icon: React.FC<{ name: IconName; size?: number; color?: string }> = ({
  name,
  size = 26,
  color = COLORS.accent,
}) => (
  <Image
    source={ICONS[name]}
    fadeDuration={0}
    style={{ width: size, height: size, tintColor: color }}
  />
);

export const IconButton: React.FC<IconButtonProps> = ({
  icon,
  label,
  onPress,
  disabled = false,
  onDisabledPress,
  onName,
}) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={label}
    accessibilityState={{ disabled }}
    // Left out rather than false, which would overwrite the state read out above
    disabled={(disabled && !onDisabledPress) || undefined}
    onPress={disabled ? onDisabledPress : onPress}
    onLongPress={onName && (() => onName(label))}
    style={({ pressed }) => [styles.button, disabled && styles.disabled, pressed && styles.pressed]}
  >
    <Icon name={icon} />
  </Pressable>
);

const styles = StyleSheet.create({
  button: {
    width: ICON_BUTTON_SIZE,
    height: ICON_BUTTON_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: ICON_BUTTON_SIZE / 2,
  },
  disabled: { opacity: 0.28 },
  pressed: { backgroundColor: COLORS.pressed },
});
