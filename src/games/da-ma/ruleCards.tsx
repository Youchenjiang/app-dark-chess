/**
 * How to play, for the cards one swipes through
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, FACTION_INK, MAX_FONT_SCALE } from '../../ui/theme';
import type { GameRules, RuleCard } from '../types';
import { Die } from './Die';
import { HORSES, TURNS_PER_PLAYER } from './engine';
import { Horse, Horses } from './Horse';

const LARGEST = 46;
/** Six squares of road, and the gaps between them */
const squareFor = (width: number) => Math.min(LARGEST, Math.floor((width - 15) / 6));
const pieceOn = (square: number) => square * 0.84;

const CARDS: RuleCard[] = [
  {
    line: '一顆骰子走一匹',
    spoken: '骰子是二、三、五，馬可以走二、三或五步',
    Picture: ({ width }) => {
      const square = squareFor(width);
      const piece = pieceOn(square);
      return (
        <View style={styles.picture}>
          <View style={[styles.row, styles.apart]}>
            {[2, 3, 5].map(value => (
              <Die key={value} value={value} size={44} ink={FACTION_INK.red} />
            ))}
          </View>
          <Strip
            square={square}
            squares={[<Horse key="horse" color="red" size={piece} />, null, DOT, DOT, null, DOT]}
          />
        </View>
      );
    },
  },
  {
    line: '撞回落單的馬，再擲一次',
    spoken: '紅馬走到黑馬那格，黑馬回起點',
    Picture: ({ width }) => {
      const square = squareFor(width);
      const piece = pieceOn(square);
      return (
        <View style={styles.picture}>
          <Strip
            square={square}
            squares={[
              <Horse key="horse" color="red" size={piece} />,
              null,
              <View key="hit" style={styles.capture}>
                <Horse color="black" size={piece} />
              </View>,
              null,
            ]}
          />
          <View style={styles.down} />
          <View style={[styles.row, styles.apart]}>
            <Horse color="black" size={piece} />
            <Caption text="回起點" />
          </View>
        </View>
      );
    },
  },
  {
    line: '疊起來或進驛站就安全',
    spoken: '兩匹疊在一起撞不到，別人也過不去；驛站裡誰都不會被撞',
    Picture: ({ width }) => {
      const square = squareFor(width);
      const piece = pieceOn(square);
      return (
        <View style={styles.cases}>
          <View style={[styles.row, styles.apart]}>
            <View style={[styles.square, { width: square, height: square }]}>
              <Horses color="black" size={piece} count={2} />
            </View>
            <Caption text="撞不到，也過不去" />
          </View>
          <View style={[styles.row, styles.apart]}>
            <View style={[styles.square, styles.station, { width: square, height: square }]}>
              <Text allowFontScaling={false} style={styles.stationName}>
                驛
              </Text>
            </View>
            <Caption text="誰都不會被撞" />
          </View>
        </View>
      );
    },
  },
  {
    line: '四匹先到終點就贏',
    spoken: '四匹紅馬都到終點',
    Picture: ({ width }) => {
      const square = squareFor(width);
      const piece = pieceOn(square);
      return (
        <View style={styles.home}>
          <Text allowFontScaling={false} style={styles.homeName}>
            終點
          </Text>
          <View style={styles.row}>
            {Array.from({ length: HORSES }, (_, i) => (
              <Horse key={i} color="red" size={piece} />
            ))}
          </View>
        </View>
      );
    },
  },
];

const DETAILS = [
  '同一匹可以連走好幾顆骰子',
  '走得動就一定要走',
  '走不動就跳過',
  '三顆一樣也多擲一次',
  '「關」是函谷關，也是驛站',
  '到終點不用剛好',
  `每人 ${TURNS_PER_PLAYER} 輪後，比到終點的馬`,
  '一樣多就比誰走得遠',
  '誰先擲用抽的',
  '改自宋代李清照寫過的打馬',
];

export const rules = (): GameRules => ({ cards: CARDS, details: DETAILS });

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
const Strip: React.FC<{ square: number; squares: React.ReactNode[] }> = ({ square, squares }) => (
  <View style={styles.row}>
    {squares.map((content, i) => (
      <View key={i} style={[styles.square, { width: square, height: square }]}>
        {content}
      </View>
    ))}
  </View>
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
  picture: { alignItems: 'center', gap: 20 },
  square: {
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
  capture: { borderWidth: 3, borderRadius: LARGEST / 2, borderColor: COLORS.capture },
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
