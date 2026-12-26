/**
 * EmblemBoard - The piece of wooden board behind a game's picture in the menu, the same for all
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { COLORS } from '../ui/theme';

const FRAME = 0.05;
/** Space inside the frame, as a part of the size */
export const EMBLEM_INSIDE = 1 - FRAME * 2;

export const EmblemBoard: React.FC<{ size: number; children: React.ReactNode }> = ({
  size,
  children,
}) => (
  <View
    testID="emblem"
    style={[
      styles.board,
      { width: size, height: size, borderRadius: size * 0.18, borderWidth: size * FRAME },
    ]}
  >
    {children}
  </View>
);

const styles = StyleSheet.create({
  board: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: COLORS.board,
    borderColor: COLORS.boardFrame,
  },
});
