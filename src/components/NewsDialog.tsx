/**
 * NewsDialog - What is new in this version, in a few lines
 */

import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { news, version } from '../../version.json';
import { COLORS, MAX_READING_SCALE } from '../ui/theme';
import { Button } from './Button';
import { Dialog } from './Dialog';

export const NewsDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <Dialog
    title={`${version} 更新`}
    onClose={onClose}
    footer={<Button kind="primary" label="知道了" onPress={onClose} />}
  >
    {(news as string[]).map(line => (
      <Text key={line} maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.line}>
        {line}
      </Text>
    ))}
  </Dialog>
);

const styles = StyleSheet.create({
  line: { fontSize: 17, lineHeight: 26, marginBottom: 10, color: COLORS.text },
});
