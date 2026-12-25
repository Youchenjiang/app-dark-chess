/**
 * Toast - Short message below the board that goes away by itself
 */

import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text } from 'react-native';
import { MAX_READING_SCALE } from '../ui/theme';

interface ToastProps {
  message: string;
  onDismiss: () => void;
  duration?: number;
}

export const Toast: React.FC<ToastProps> = ({ message, onDismiss, duration = 2000 }) => {
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const fade = (toValue: number) =>
      Animated.timing(opacity, { toValue, duration: 150, useNativeDriver: true });
    fade(1).start();
    const timer = setTimeout(() => fade(0).start(onDismiss), duration);
    return () => clearTimeout(timer);
  }, [message, duration, opacity, onDismiss]);

  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      pointerEvents="none"
      style={[styles.toast, { opacity }]}
    >
      <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.text}>
        {message}
      </Text>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    // Over the captured pieces, never over the board
    bottom: 8,
    alignSelf: 'center',
    maxWidth: '88%',
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 22,
    backgroundColor: 'rgba(45, 30, 16, 0.94)',
  },
  text: { color: '#FFFFFF', fontSize: 15, textAlign: 'center' },
});
