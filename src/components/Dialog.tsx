/**
 * Dialog - Card over a dimmed screen
 */

import React from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { COLORS, MAX_READING_SCALE } from '../ui/theme';

interface DialogProps {
  title: string;
  onClose: () => void;
  footer: React.ReactNode;
  children?: React.ReactNode;
}

export const Dialog: React.FC<DialogProps> = ({ title, onClose, footer, children }) => (
  <Modal transparent visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
    <View style={styles.backdrop}>
      <View style={styles.card} accessibilityViewIsModal>
        <Text
          maxFontSizeMultiplier={MAX_READING_SCALE}
          accessibilityRole="header"
          style={styles.title}
        >
          {title}
        </Text>
        {children && <ScrollView style={styles.body}>{children}</ScrollView>}
        <View style={styles.footer}>{footer}</View>
      </View>
    </View>
  </Modal>
);

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor: 'rgba(38, 26, 14, 0.6)',
  },
  card: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '88%',
    padding: 20,
    borderRadius: 16,
    backgroundColor: COLORS.surface,
  },
  title: { fontSize: 24, fontWeight: 'bold', color: COLORS.text, textAlign: 'center' },
  body: { flexGrow: 0, flexShrink: 1, marginTop: 12 },
  footer: { marginTop: 16, gap: 10 },
});
