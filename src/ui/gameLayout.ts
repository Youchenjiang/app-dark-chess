/**
 * Layout of a screen with a board: the board gets whatever the rows above it leave
 */

import { useState } from 'react';
import { LayoutChangeEvent, StyleSheet, useWindowDimensions } from 'react-native';
import { MAX_CONTENT_WIDTH } from './theme';

const SIDE_PADDING = 10;
/** Everything except the board; only used until the real space has been measured */
const ESTIMATED_CHROME = 170;
/** Height of a row of icons */
const HEADER_HEIGHT = 44;

/** Space for the board, and the handler that measures it */
export function useBoardArea() {
  const window = useWindowDimensions();
  const [measured, setMeasured] = useState<{ width: number; height: number } | null>(null);
  return {
    area: measured ?? {
      width: Math.min(window.width, MAX_CONTENT_WIDTH) - SIDE_PADDING * 2,
      height: window.height - ESTIMATED_CHROME,
    },
    onLayout: ({ nativeEvent: { layout } }: LayoutChangeEvent) =>
      setMeasured({ width: layout.width, height: layout.height }),
  };
}

export const gameStyles = StyleSheet.create({
  screen: {
    flex: 1,
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    alignSelf: 'center',
    paddingHorizontal: SIDE_PADDING,
    paddingTop: 4,
    paddingBottom: 12,
    gap: 5,
  },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: HEADER_HEIGHT },
  spacer: { flex: 1 },
  boardArea: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
