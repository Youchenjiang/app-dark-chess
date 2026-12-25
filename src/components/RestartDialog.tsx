/**
 * RestartDialog - Asked before a new game replaces an unfinished one
 */

import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { COLORS, MAX_READING_SCALE } from '../ui/theme';
import { Button } from './Button';
import { Dialog } from './Dialog';

interface RestartDialogProps {
  onConfirm: () => void;
  onCancel: () => void;
}

export const RestartDialog: React.FC<RestartDialogProps> = ({ onConfirm, onCancel }) => (
  <Dialog
    title="要重新開始嗎？"
    onClose={onCancel}
    footer={
      <>
        <Button kind="primary" label="重新開始" onPress={onConfirm} />
        <Button label="留著這一局" onPress={onCancel} />
      </>
    }
  >
    <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.text}>
      上一局還沒下完，重新開始後就回不來了。
    </Text>
  </Dialog>
);

const styles = StyleSheet.create({
  text: { fontSize: 16, lineHeight: 24, textAlign: 'center', color: COLORS.text },
});
