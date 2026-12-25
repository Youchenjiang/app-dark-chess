/**
 * KnockedOutDialog - Shown when the person is out while the computers could still play on
 */

import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { COLORS, MAX_READING_SCALE } from '../ui/theme';
import { Button } from './Button';
import { Dialog } from './Dialog';

interface KnockedOutDialogProps {
  onRematch: () => void;
  onWatch: () => void;
  onHome: () => void;
}

export const KnockedOutDialog: React.FC<KnockedOutDialogProps> = ({
  onRematch,
  onWatch,
  onHome,
}) => (
  <Dialog
    title="你出局了"
    onClose={onWatch}
    footer={
      <>
        <Button kind="primary" label="再來一局" onPress={onRematch} />
        <Button label="看電腦下完" onPress={onWatch} />
        <Button label="回主選單" onPress={onHome} />
      </>
    }
  >
    <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.text}>
      這局算輸。另外兩個電腦還沒分出勝負。
    </Text>
  </Dialog>
);

const styles = StyleSheet.create({
  text: { fontSize: 16, lineHeight: 24, textAlign: 'center', color: COLORS.text },
});
