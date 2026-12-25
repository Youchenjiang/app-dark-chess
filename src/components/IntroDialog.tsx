/**
 * IntroDialog - Three things to know, shown before the first game of each mode
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { FactionColor, Piece, PieceType } from '../core/types';
import { COLORS, MAX_READING_SCALE } from '../ui/theme';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { PieceDisc } from './PieceDisc';

const SIZE = 40;

const sample = (type: PieceType, isRevealed = true): Piece => ({
  id: type,
  type,
  factionId: 'team-c',
  isRevealed,
  isDead: false,
});

const Disc: React.FC<{ type: PieceType; color: FactionColor; glyph: string }> = ({
  type,
  color,
  glyph,
}) => <PieceDisc piece={{ ...sample(type), glyph }} color={color} size={SIZE} />;

interface IntroDialogProps {
  modeId: string;
  onStart: () => void;
  onRules: () => void;
}

export const IntroDialog: React.FC<IntroDialogProps> = ({ modeId, onStart, onRules }) => {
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
      <Step text="點一顆蓋著的棋把它翻開。第一次翻到哪一方，你就是哪一方。">
        <PieceDisc piece={sample('Rook', false)} color="black" size={SIZE} />
        <Disc type="Rook" color="red" glyph="俥" />
      </Step>
      <Step text="點自己的棋。綠點是能走的地方，紅圈是能吃的棋。">
        <View style={styles.move}>
          <View style={styles.moveDot} />
        </View>
        <View style={styles.capture}>
          <PieceDisc piece={{ ...sample('Horse'), glyph: '馬' }} color="black" size={SIZE - 6} />
        </View>
      </Step>
      {isThreeKingdoms ? (
        <Step text="棋子不分大小，兵也能吃車。吃光另外兩方就贏。">
          <Disc type="Pawn" color="green" glyph="兵" />
          <Disc type="Rook" color="black" glyph="車" />
        </Step>
      ) : (
        <Step text="大的吃小的，但兵卒能吃帥將。吃光對手就贏。">
          <Disc type="King" color="black" glyph="將" />
          <Disc type="Pawn" color="red" glyph="兵" />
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
