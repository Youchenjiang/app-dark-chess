/**
 * IntroDialog - Three things to know, shown before the first game of each mode
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, MAX_READING_SCALE } from '../ui/theme';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { SampleDisc } from './PieceDisc';

const SIZE = 40;

interface IntroDialogProps {
  modeId: string;
  /** The person's side, when it was picked instead of left to the first flip */
  ownSide?: string;
  onStart: () => void;
  onRules: () => void;
}

export const IntroDialog: React.FC<IntroDialogProps> = ({ modeId, ownSide, onStart, onRules }) => {
  const isThreeKingdoms = modeId === 'three-kingdoms';

  return (
    <Dialog
      title={isThreeKingdoms ? '三國暗棋怎麼玩' : '經典暗棋怎麼玩'}
      onClose={onStart}
      footer={
        <>
          <Button kind="primary" label="開始玩" onPress={onStart} />
          <Button label="看完整玩法" onPress={onRules} />
        </>
      }
    >
      <Step
        text={`點一顆蓋著的棋把它翻開。${
          ownSide ? `這一局你是${ownSide}。` : '第一次翻到哪一方，你就是哪一方。'
        }`}
      >
        <SampleDisc type="Rook" color="black" size={SIZE} />
        <SampleDisc type="Rook" color="red" glyph="俥" size={SIZE} />
      </Step>
      <Step text="點自己的棋。綠點是能走的地方，紅圈是能吃的棋。">
        <View style={styles.move}>
          <View style={styles.moveDot} />
        </View>
        <View style={styles.capture}>
          <SampleDisc type="Horse" color="black" glyph="馬" size={SIZE - 8} />
        </View>
      </Step>
      {isThreeKingdoms ? (
        <Step text="棋子不分大小，兵也能吃車。吃光另外兩方就贏。">
          <SampleDisc type="Pawn" color="green" glyph="兵" size={SIZE} />
          <SampleDisc type="Rook" color="black" glyph="車" size={SIZE} />
        </Step>
      ) : (
        <Step text="大的吃小的，但兵卒能吃帥將。吃光對手就贏。">
          <SampleDisc type="King" color="black" glyph="將" size={SIZE} />
          <SampleDisc type="Pawn" color="red" glyph="兵" size={SIZE} />
        </Step>
      )}
    </Dialog>
  );
};

const Step: React.FC<{ text: string; children: React.ReactNode }> = ({ text, children }) => (
  <View style={styles.step}>
    <View style={styles.picture} importantForAccessibility="no-hide-descendants">
      {children}
    </View>
    <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.text}>
      {text}
    </Text>
  </View>
);

const styles = StyleSheet.create({
  step: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 14 },
  picture: { flexDirection: 'row', gap: 6 },
  text: { flex: 1, fontSize: 16, lineHeight: 24, color: COLORS.text },
  move: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  moveDot: { width: 16, height: 16, borderRadius: 8, backgroundColor: COLORS.move },
  capture: {
    width: SIZE,
    height: SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: SIZE / 2,
    borderWidth: 3,
    borderColor: COLORS.capture,
  },
});
