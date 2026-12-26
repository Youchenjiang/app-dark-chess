/**
 * Rules - Pictures of who beats whom and of the special places, details behind one press
 */

import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '../../components/Button';
import { Icon } from '../../components/IconButton';
import { COLORS, MAX_READING_SCALE } from '../../ui/theme';
import { ArmyPiece } from './ArmyPiece';
import { QUIET_LIMIT } from './engine';
import { BOMB, FLAG, MINE, SAPPER } from './pieces';

const WIDTH = 42;
const HEIGHT = 34;

const Line: React.FC<{ strong?: boolean; children: React.ReactNode }> = ({ strong, children }) => (
  <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={strong ? styles.strong : styles.text}>
    {children}
  </Text>
);

const MORE = [
  '軍旗被奪，或沒有棋能走，就出局',
  '最後留下的一方贏',
  `連續 ${QUIET_LIMIT} 步沒人交戰：吃最多的贏，一樣多和棋`,
  '一樣大就同歸於盡',
  '交戰後只看得到誰留下，看不到是什麼棋',
  '點對手的棋，看你知道它多大',
  '司令陣亡，自己的軍旗會亮出來',
  '細線走一步；鐵路不能越過棋子',
  '左右兩條鐵路直通隔壁',
  '工兵在鐵路上可以轉彎',
];

export const Rules: React.FC = () => {
  const [showsMore, setShowsMore] = useState(false);
  return (
    <View style={styles.rules}>
      <Line strong>奪軍旗，大吃小</Line>
      <View
        accessible
        accessibilityLabel="從大到小：司令、軍長、師長、旅長、團長、營長、連長、排長、工兵"
        style={styles.ranks}
      >
        {[...'123456789'].map((kind, i) => (
          <React.Fragment key={kind}>
            {i > 0 && <Icon name="next" size={10} color={COLORS.textMuted} />}
            <ArmyPiece side={0} kind={kind} width={WIDTH} height={HEIGHT} />
          </React.Fragment>
        ))}
      </View>

      <View style={styles.row}>
        <View style={styles.picture}>
          <ArmyPiece side={0} kind={SAPPER} width={WIDTH} height={HEIGHT} />
          <Icon name="next" size={14} color={COLORS.textMuted} />
          <ArmyPiece side={1} kind={MINE} width={WIDTH} height={HEIGHT} />
        </View>
        <Line>只有工兵能挖</Line>
      </View>
      <View style={styles.row}>
        <View style={styles.picture}>
          <ArmyPiece side={0} kind={BOMB} width={WIDTH} height={HEIGHT} />
          <Icon name="close" size={14} color={COLORS.capture} />
          <ArmyPiece side={1} kind="1" width={WIDTH} height={HEIGHT} />
        </View>
        <Line>碰到誰都同歸於盡</Line>
      </View>
      <View style={styles.row}>
        <View style={styles.picture}>
          <View style={styles.camp} />
        </View>
        <Line>行營：進去不會被吃</Line>
      </View>
      <View style={styles.row}>
        <View style={styles.picture}>
          <View style={styles.base} />
          <ArmyPiece side={1} kind={FLAG} width={WIDTH} height={HEIGHT} />
        </View>
        <Line>大本營：進去不能再走</Line>
      </View>
      <View style={styles.row}>
        <View style={styles.picture}>
          <View style={styles.rail}>
            <View style={styles.railLight} />
          </View>
        </View>
        <Line>鐵路：直走不限步</Line>
      </View>

      {showsMore ? (
        <View style={styles.more}>
          {MORE.map(line => (
            <Line key={line}>{line}</Line>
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
  strong: { fontSize: 17, fontWeight: 'bold', textAlign: 'center', color: COLORS.text },
  text: { flexShrink: 1, fontSize: 16, lineHeight: 24, color: COLORS.text },
  ranks: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    rowGap: 6,
    columnGap: 1,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  picture: {
    width: 104,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  camp: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2.5,
    borderColor: COLORS.boardLine,
    backgroundColor: '#F8E9CB',
  },
  base: {
    width: 38,
    height: 26,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#5B3516',
    backgroundColor: '#8C5A2B',
  },
  rail: { width: 92, height: 5, justifyContent: 'center', backgroundColor: '#5B3516' },
  railLight: { height: 1.5, backgroundColor: '#F1DDB5' },
  more: { gap: 6 },
});
