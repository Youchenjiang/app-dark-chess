/**
 * How to play, for the cards one swipes through
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Icon } from '../../components/IconButton';
import { COLORS, MAX_FONT_SCALE, ONE_LINE } from '../../ui/theme';
import type { GameRules, RuleCard } from '../types';
import { ArmyPiece } from './ArmyPiece';
import { QUIET_LIMIT } from './engine';
import { BOMB, FLAG, MINE, SAPPER } from './pieces';

const ROWS = ['123', '456', '789'];

/** Every rank from the highest to the lowest, read like words on a page */
const Ranks: RuleCard['Picture'] = ({ width, height }) => {
  const piece = { width: Math.floor((width - 72) / 3), height: Math.floor((height - 40) / 3) };
  return (
    <View style={styles.ranks}>
      {ROWS.map(row => (
        <View key={row} style={styles.row}>
          {[...row].map(kind => (
            <React.Fragment key={kind}>
              <View style={kind === '1' && styles.gone}>
                <Icon name="next" size={18} color={COLORS.textMuted} />
              </View>
              <ArmyPiece side={0} kind={kind} {...piece} />
            </React.Fragment>
          ))}
        </View>
      ))}
    </View>
  );
};

/** What takes a mine, and what a bomb does */
const Special: RuleCard['Picture'] = ({ width, height }) => {
  const piece = { width: Math.floor(width * 0.3), height: Math.floor(height * 0.3) };
  return (
    <View style={styles.pairs}>
      <View style={styles.pair}>
        <ArmyPiece side={0} kind={SAPPER} {...piece} />
        <Icon name="next" size={28} color={COLORS.capture} />
        <ArmyPiece side={1} kind={MINE} {...piece} />
      </View>
      <View style={styles.pair}>
        <View style={styles.faded}>
          <ArmyPiece side={0} kind={BOMB} {...piece} />
        </View>
        <Icon name="close" size={28} color={COLORS.capture} />
        <View style={styles.faded}>
          <ArmyPiece side={1} kind="1" {...piece} />
        </View>
      </View>
    </View>
  );
};

const Caption: React.FC<{ children: string }> = ({ children }) => (
  <Text {...ONE_LINE} maxFontSizeMultiplier={MAX_FONT_SCALE} style={styles.caption}>
    {children}
  </Text>
);

const Places: RuleCard['Picture'] = ({ height }) => {
  const size = Math.floor(height * 0.24);
  return (
    <View style={styles.places}>
      <View style={styles.place}>
        <View style={styles.sign}>
          <View style={[styles.camp, { width: size, height: size, borderRadius: size / 2 }]} />
        </View>
        <Caption>行營：不會被吃</Caption>
      </View>
      <View style={styles.place}>
        <View style={styles.sign}>
          <View style={[styles.base, { width: size * 1.4, height: size * 0.9 }]} />
        </View>
        <Caption>大本營：不能再走</Caption>
      </View>
      <View style={styles.place}>
        <View style={styles.sign}>
          <View style={styles.rail}>
            <View style={styles.railLight} />
          </View>
        </View>
        <Caption>鐵路：走多遠都行</Caption>
      </View>
    </View>
  );
};

const Flag: RuleCard['Picture'] = ({ width, height }) => {
  const piece = { width: Math.floor(width * 0.34), height: Math.floor(height * 0.36) };
  return (
    <View style={styles.pair}>
      <ArmyPiece side={0} kind="8" {...piece} />
      <Icon name="next" size={32} color={COLORS.capture} />
      <ArmyPiece side={1} kind={FLAG} {...piece} />
    </View>
  );
};

export const rules = (): GameRules => ({
  cards: [
    {
      line: '大吃小，一樣大都消失',
      spoken: '從大到小：司令、軍長、師長、旅長、團長、營長、連長、排長、工兵',
      Picture: Ranks,
    },
    {
      line: '工兵挖雷，炸彈換一顆',
      spoken: '只有工兵能挖地雷；炸彈碰到誰，兩顆都消失',
      Picture: Special,
    },
    { line: '三種特別的地方', Picture: Places },
    { line: '奪走軍旗，那一方就出局', spoken: '走到對手的軍旗上，就奪走它', Picture: Flag },
  ],
  details: [
    '最後留下的一方贏',
    '沒有棋能走，也出局',
    `${QUIET_LIMIT} 步沒人交戰，吃最多的贏`,
    '吃得一樣多就和棋',
    '交戰後只看得到誰留下',
    '點對手的棋，看你知道多少',
    '司令陣亡，軍旗會亮出來',
    '細線一次走一步',
    '鐵路上不能越過棋子',
    '左右兩條鐵路直通隔壁',
    '工兵在鐵路上可以轉彎',
  ],
});

const styles = StyleSheet.create({
  ranks: { gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  gone: { opacity: 0 },
  pairs: { gap: 24 },
  pair: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  faded: { opacity: 0.5 },
  places: { gap: 18 },
  place: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  sign: { width: 84, alignItems: 'center' },
  caption: { flexShrink: 1, fontSize: 17, color: COLORS.text },
  camp: { borderWidth: 3, borderColor: COLORS.boardLine, backgroundColor: '#F8E9CB' },
  base: { borderRadius: 6, borderWidth: 2, borderColor: '#5B3516', backgroundColor: '#8C5A2B' },
  rail: { width: 84, height: 9, justifyContent: 'center', backgroundColor: '#5B3516' },
  railLight: { height: 3, backgroundColor: '#F1DDB5' },
});
