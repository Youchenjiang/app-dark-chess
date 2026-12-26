/**
 * How to play, for the cards one swipes through
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon } from '../../components/IconButton';
import { COLORS } from '../../ui/theme';
import type { GameRules, RuleCard, SideColor } from '../types';
import { Stone } from './Stone';

/** Null is an empty square, 'here' the place for the next stone */
type Square = SideColor | 'here' | null;

const Squares: React.FC<{ rows: Square[][]; cell: number }> = ({ rows, cell }) => (
  <View style={styles.board}>
    {rows.map((row, i) => (
      <View key={i} style={styles.row}>
        {row.map((square, j) => (
          <View key={j} style={[styles.square, { width: cell, height: cell }]}>
            {square === 'here' ? (
              <View style={[styles.dot, { width: cell * 0.4, height: cell * 0.4 }]} />
            ) : (
              square && <Stone color={square} size={cell * 0.84} />
            )}
          </View>
        ))}
      </View>
    ))}
  </View>
);

const trap = (between: SideColor[]): RuleCard => ({
  line: '夾住一整排，全變你的',
  spoken: '黑棋下在空位，和另一顆黑棋夾住中間的棋，全部變成黑棋',
  Picture: ({ width }) => {
    const cell = Math.min(52, Math.floor(width / 5));
    return (
      <View style={styles.steps}>
        <Squares cell={cell} rows={[['black', ...between, 'here']]} />
        <Icon name="down" size={28} color={COLORS.textMuted} />
        <Squares cell={cell} rows={[['black', 'black', 'black', 'black']]} />
      </View>
    );
  },
});

const directions = (a: SideColor, b: SideColor): RuleCard => ({
  line: '橫、直、斜都可以夾',
  spoken: '下在角落，橫的、直的和斜的三排一起翻',
  Picture: ({ height }) => (
    <Squares
      cell={Math.floor(height / 4.3)}
      rows={[
        ['here', a, b, 'black'],
        [b, a, null, null],
        [a, null, b, null],
        ['black', null, null, 'black'],
      ]}
    />
  ),
});

const COUNTS: [SideColor, number][] = [
  ['black', 1],
  ['green', 0.65],
  ['red', 0.45],
];
const most = (playerCount: number): RuleCard => ({
  line: '下完時，棋最多的贏',
  spoken: '大家都不能下就結束，棋子最多的贏',
  Picture: ({ width, height }) => {
    const size = Math.floor(height * 0.2);
    return (
      <View style={styles.bars}>
        {COUNTS.slice(0, playerCount).map(([color, part], i) => (
          <View key={color} style={styles.bar}>
            <View style={[styles.stone, i === 0 && styles.winner]}>
              <Stone color={color} size={size} />
            </View>
            <View style={[styles.count, { width: width * 0.55 * part, height: size * 0.5 }]} />
          </View>
        ))}
      </View>
    );
  },
});

export const rules = (playerCount: number): GameRules => {
  const [a, b]: SideColor[] = playerCount === 2 ? ['green', 'green'] : ['green', 'red'];
  return {
    cards: [trap([a, b]), directions(a, b), most(playerCount)],
    details: [
      '一定要夾得到才能下',
      '一次可以翻好幾排',
      '沒地方夾就跳過這一輪',
      '棋全被翻走，可放任何棋旁邊',
      '一樣多就和棋',
    ],
  };
};

const styles = StyleSheet.create({
  board: { borderRadius: 4, backgroundColor: COLORS.board },
  row: { flexDirection: 'row' },
  square: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 0.5,
    borderColor: COLORS.boardLine,
  },
  dot: {
    borderRadius: 20,
    borderWidth: 2,
    borderColor: COLORS.accentText,
    backgroundColor: COLORS.move,
  },
  steps: { alignItems: 'center', gap: 12 },
  bars: { gap: 14 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stone: { padding: 3, borderWidth: 3, borderRadius: 40, borderColor: 'transparent' },
  winner: { borderColor: COLORS.select },
  count: { borderRadius: 4, backgroundColor: COLORS.board },
});
