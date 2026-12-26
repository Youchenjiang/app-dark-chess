/**
 * The rules as four cards: one picture and one short line each. Everything else is in DETAILS.
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, FACTION_INK, MAX_FONT_SCALE } from '../../ui/theme';
import type { SideColor } from '../types';
import { Die } from './Die';
import { HORSES, TURNS_PER_PLAYER } from './engine';
import { Horse, Horses } from './Horse';

export interface Card {
  line: string;
  /** What the picture shows, for screen readers */
  spoken: string;
  Picture: React.FC;
}

const SQUARE = 38;
const PIECE = SQUARE * 0.84;

export const CARDS: readonly Card[] = [
  {
    line: '一顆骰子走一匹',
    spoken: '骰子是二、三、五，馬可以走二、三或五步',
    Picture: () => (
      <>
        <View style={[styles.row, styles.apart]}>
          {[2, 3, 5].map(value => (
            <Die key={value} value={value} size={44} ink={FACTION_INK.red} />
          ))}
        </View>
        <Strip
          squares={[<Horse key="horse" color="red" size={PIECE} />, null, DOT, DOT, null, DOT]}
        />
      </>
    ),
  },
  {
    line: '撞回落單的馬，再擲一次',
    spoken: '紅馬走到黑馬那格，黑馬回起點',
    Picture: () => (
      <>
        <Strip
          squares={[
            <Horse key="horse" color="red" size={PIECE} />,
            null,
            <View key="hit" style={styles.capture}>
              <Horse color="black" size={PIECE} />
            </View>,
            null,
          ]}
        />
        <View style={styles.down} />
        <View style={[styles.row, styles.apart]}>
          <Horse color="black" size={PIECE} />
          <Caption text="回起點" />
        </View>
      </>
    ),
  },
  {
    line: '疊起來或進驛站就安全',
    spoken: '兩匹疊在一起撞不到，別人也過不去；驛站裡誰都不會被撞',
    Picture: () => (
      <View style={styles.cases}>
        <View style={[styles.row, styles.apart]}>
          <View style={styles.square}>
            <Pair color="black" />
          </View>
          <Caption text="撞不到，也過不去" />
        </View>
        <View style={[styles.row, styles.apart]}>
          <View style={[styles.square, styles.station]}>
            <Text allowFontScaling={false} style={styles.stationName}>
              驛
            </Text>
          </View>
          <Caption text="誰都不會被撞" />
        </View>
      </View>
    ),
  },
  {
    line: '四匹先到終點就贏',
    spoken: '四匹紅馬都到終點',
    Picture: () => (
      <View style={styles.home}>
        <Text allowFontScaling={false} style={styles.homeName}>
          終點
        </Text>
        <View style={styles.row}>
          {Array.from({ length: HORSES }, (_, i) => (
            <Horse key={i} color="red" size={PIECE} />
          ))}
        </View>
      </View>
    ),
  },
];

export const DETAILS: readonly string[] = [
  '同一匹可以連走好幾顆骰子',
  '走得動就一定要走，走不動就跳過',
  '三顆一樣也多擲一次',
  '「關」是函谷關，也是驛站',
  '到終點不用剛好',
  `每人 ${TURNS_PER_PLAYER} 輪還沒分出勝負，比到終點的馬，再比誰走得遠`,
  '誰先擲用抽的',
  '改自宋代的打馬，李清照寫過專書',
];

const DOT = (
  <View
    key="dot"
    style={{
      width: 16,
      height: 16,
      borderRadius: 8,
      borderWidth: 2,
      borderColor: COLORS.accentText,
      backgroundColor: COLORS.move,
    }}
  />
);

/** A piece of the road */
const Strip: React.FC<{ squares: React.ReactNode[] }> = ({ squares }) => (
  <View style={styles.row}>
    {squares.map((content, i) => (
      <View key={i} style={styles.square}>
        {content}
      </View>
    ))}
  </View>
);

const Pair: React.FC<{ color: SideColor }> = ({ color }) => (
  <Horses color={color} size={PIECE} count={2} />
);

const Caption: React.FC<{ text: string }> = ({ text }) => (
  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={styles.caption}>
    {text}
  </Text>
);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  apart: { gap: 14 },
  cases: { gap: 16 },
  square: {
    width: SQUARE,
    height: SQUARE,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.board,
  },
  station: { backgroundColor: '#94683B' },
  stationName: {
    fontSize: 22,
    lineHeight: 29,
    fontWeight: 'bold',
    color: '#F5DFB6',
    includeFontPadding: false,
  },
  capture: { borderWidth: 3, borderRadius: SQUARE / 2, borderColor: COLORS.capture },
  down: {
    width: 12,
    height: 12,
    borderRightWidth: 2,
    borderBottomWidth: 2,
    borderColor: COLORS.textMuted,
    transform: [{ rotate: '45deg' }],
  },
  caption: { fontSize: 16, color: COLORS.text },
  home: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 14,
    borderWidth: 3,
    borderColor: COLORS.boardFrame,
    borderRadius: 6,
    backgroundColor: COLORS.board,
  },
  homeName: {
    fontSize: 22,
    lineHeight: 29,
    fontWeight: 'bold',
    color: COLORS.boardFrame,
    includeFontPadding: false,
  },
});
