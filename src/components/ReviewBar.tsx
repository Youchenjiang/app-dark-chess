/**
 * ReviewBar - Step through a finished game
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Match } from '../core/types';
import { describeLastAction } from '../ui/labels';
import { COLORS, MAX_FONT_SCALE, ONE_LINE } from '../ui/theme';
import { Button } from './Button';

interface ReviewBarProps {
  match: Match;
  playerNames: string[];
  /** Position in the game, 0 being the start */
  step: number;
  stepCount: number;
  onStep: (step: number) => void;
}

export const ReviewBar: React.FC<ReviewBarProps> = ({
  match,
  playerNames,
  step,
  stepCount,
  onStep,
}) => (
  <View style={styles.bar}>
    <View style={styles.text}>
      <Text
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        testID="review-step"
        {...ONE_LINE}
        style={styles.title}
      >
        {`第 ${step}／${stepCount} 步`}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} {...ONE_LINE} style={styles.detail}>
        {describeLastAction(match, playerNames)}
      </Text>
    </View>
    <Button compact label="上一步" disabled={step === 0} onPress={() => onStep(step - 1)} />
    <Button compact label="下一步" disabled={step === stepCount} onPress={() => onStep(step + 1)} />
  </View>
);

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: 8 },
  text: { flex: 1 },
  title: { fontSize: 16, fontWeight: 'bold', color: COLORS.text },
  detail: { fontSize: 14, color: COLORS.textMuted, marginTop: 2 },
});
