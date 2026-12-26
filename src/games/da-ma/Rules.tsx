/**
 * Rules - How to play: four cards to leaf through, by swiping or with the arrows
 */

import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, MAX_READING_SCALE, ONE_LINE } from '../../ui/theme';
import { CARDS, DETAILS } from './cards';

/** How far a finger has to go sideways to turn to the next card */
const SWIPE = 40;

export const Rules: React.FC<{ playerCount: number }> = () => {
  const [page, setPage] = useState(0);
  const [showsDetails, setShowsDetails] = useState(false);
  const fingerDown = useRef(0);
  const { line, spoken, Picture } = CARDS[page];
  const turn = (by: number) => setPage(now => Math.min(Math.max(now + by, 0), CARDS.length - 1));

  if (showsDetails) {
    return (
      <View style={styles.rules}>
        {DETAILS.map(detail => (
          <Text key={detail} maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.detail}>
            {detail}
          </Text>
        ))}
        <TextButton label="看圖" onPress={() => setShowsDetails(false)} />
      </View>
    );
  }
  return (
    <View
      testID="rule-card"
      style={styles.rules}
      onTouchStart={({ nativeEvent }) => {
        fingerDown.current = nativeEvent.pageX;
      }}
      onTouchEnd={({ nativeEvent }) => {
        const way = nativeEvent.pageX - fingerDown.current;
        if (Math.abs(way) >= SWIPE) turn(way < 0 ? 1 : -1);
      }}
    >
      <View accessible accessibilityLabel={spoken} style={styles.picture}>
        <Picture />
      </View>
      <Text {...ONE_LINE} maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.line}>
        {line}
      </Text>
      <View style={styles.pages}>
        <Arrow label="上一張" isBack isOff={page === 0} onPress={() => turn(-1)} />
        <View style={styles.dots}>
          {CARDS.map((card, i) => (
            <View key={card.line} style={[styles.dot, i === page && styles.here]} />
          ))}
        </View>
        <Arrow label="下一張" isOff={page === CARDS.length - 1} onPress={() => turn(1)} />
      </View>
      <TextButton label="詳細" onPress={() => setShowsDetails(true)} />
    </View>
  );
};

const TextButton: React.FC<{ label: string; onPress: () => void }> = ({ label, onPress }) => (
  <Pressable accessibilityRole="button" onPress={onPress} style={styles.textButton}>
    <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.textButtonLabel}>
      {label}
    </Text>
  </Pressable>
);

interface ArrowProps {
  label: string;
  isBack?: boolean;
  isOff: boolean;
  onPress: () => void;
}
const Arrow: React.FC<ArrowProps> = ({ label, isBack = false, isOff, onPress }) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={label}
    accessibilityState={{ disabled: isOff }}
    disabled={isOff || undefined}
    onPress={onPress}
    style={[styles.arrow, isOff && styles.off]}
  >
    <View style={[styles.chevron, { transform: [{ rotate: isBack ? '-135deg' : '45deg' }] }]} />
  </Pressable>
);

const styles = StyleSheet.create({
  rules: { gap: 6 },
  picture: { height: 170, alignItems: 'center', justifyContent: 'center', gap: 16 },
  line: { fontSize: 19, fontWeight: 'bold', textAlign: 'center', color: COLORS.text },
  pages: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dots: { flexDirection: 'row', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.line },
  here: { backgroundColor: COLORS.accent },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.3 },
  chevron: {
    width: 12,
    height: 12,
    borderTopWidth: 2.5,
    borderRightWidth: 2.5,
    borderColor: COLORS.accent,
  },
  textButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  textButtonLabel: { fontSize: 16, color: COLORS.accent },
  detail: { fontSize: 16, lineHeight: 26, color: COLORS.text },
});
