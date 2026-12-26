/**
 * Rules - A row being trapped, before and after, and two short lines
 */

import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '../../components/Button';
import { Icon } from '../../components/IconButton';
import { COLORS, MAX_READING_SCALE } from '../../ui/theme';
import type { SideColor } from '../types';
import { Stone } from './Stone';

const CELL = 28;

const MORE = [
  '橫、直、斜都可以夾，一次能翻好幾排',
  '沒地方夾就跳過這一輪',
  '棋全被翻走了，可以放在任何棋旁邊',
  '大家都不能下就結束，一樣多算和棋',
];

/** Null is the place marked for the next stone */
const Row: React.FC<{ stones: (SideColor | null)[] }> = ({ stones }) => (
  <View style={styles.row}>
    {stones.map((color, i) => (
      <View key={i} style={styles.cell}>
        {color ? <Stone color={color} size={CELL * 0.84} /> : <View style={styles.dot} />}
      </View>
    ))}
  </View>
);

export const Rules: React.FC<{ playerCount: number }> = ({ playerCount }) => {
  const [showsMore, setShowsMore] = useState(false);
  const trapped: SideColor[] = playerCount === 2 ? ['green', 'green'] : ['green', 'red'];
  const lines = ['夾住一整排，全變你的顏色', '下完時棋子最多的贏'];

  return (
    <View style={styles.rules}>
      <View
        accessible
        accessibilityLabel="黑棋下在空位，和另一顆黑棋夾住中間兩顆，兩顆都變黑棋"
        style={styles.picture}
      >
        <Row stones={['black', ...trapped, null]} />
        <Icon name="next" size={18} color={COLORS.textMuted} />
        <Row stones={['black', 'black', 'black', 'black']} />
      </View>
      {lines.map(line => (
        <Text key={line} maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.short}>
          {line}
        </Text>
      ))}
      {showsMore ? (
        <View>
          {MORE.map(line => (
            <Text key={line} maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.more}>
              {line}
            </Text>
          ))}
        </View>
      ) : (
        <Button label="勝負和細節" onPress={() => setShowsMore(true)} />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  rules: { gap: 12 },
  picture: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  row: { flexDirection: 'row', borderRadius: 4, backgroundColor: COLORS.board },
  cell: {
    width: CELL,
    height: CELL,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 0.5,
    borderColor: COLORS.boardLine,
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: COLORS.accentText,
    backgroundColor: COLORS.move,
  },
  short: { fontSize: 17, fontWeight: 'bold', textAlign: 'center', color: COLORS.text },
  more: { fontSize: 16, lineHeight: 26, color: COLORS.text },
});
