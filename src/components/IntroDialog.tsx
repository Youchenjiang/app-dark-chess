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
  mode: { id: string; name: string };
  /** The person's side, when it was picked instead of left to the first flip */
  ownSide?: string;
  onStart: () => void;
  onRules: () => void;
}

export const IntroDialog: React.FC<IntroDialogProps> = ({ mode, ownSide, onStart, onRules }) => {
  const isThreeKingdoms = mode.id === 'three-kingdoms';

  return (
    <Dialog
      title={mode.name}
      onClose={onStart}
      footer={
        <>
          <Button kind="primary" label="開始玩" onPress={onStart} />
          <Button label="玩法" onPress={onRules} />
        </>
      }
    >
      <Step text={ownSide ? `你是${ownSide}` : '第一顆決定陣營'}>
        <SampleDisc type="Rook" color="black" size={SIZE} />
        <SampleDisc type="Rook" color="red" glyph="俥" size={SIZE} />
      </Step>
      <Step text="綠點能走，紅圈能吃">
        <View style={styles.move}>
          <View style={styles.moveDot} />
        </View>
        <View style={styles.capture}>
          <SampleDisc type="Horse" color="black" glyph="馬" size={SIZE - 8} />
        </View>
      </Step>
      {isThreeKingdoms ? (
        <Step text="不分大小，吃光就贏">
          <SampleDisc type="Pawn" color="green" glyph="兵" size={SIZE} />
          <SampleDisc type="Rook" color="black" glyph="車" size={SIZE} />
        </Step>
      ) : (
        <Step text="大吃小，但兵吃帥">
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
