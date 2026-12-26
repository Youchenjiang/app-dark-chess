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
    title="重新開始？"
    onClose={onCancel}
    footer={
      <>
        <Button kind="primary" label="重新開始" onPress={onConfirm} />
        <Button label="留著" onPress={onCancel} />
      </>
    }
  >
    <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.text}>
      這一局會不見
    </Text>
  </Dialog>
);

const styles = StyleSheet.create({
  text: { fontSize: 16, lineHeight: 24, textAlign: 'center', color: COLORS.text },
});
