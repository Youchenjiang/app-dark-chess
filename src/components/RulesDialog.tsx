/**
 * RulesDialog - How to play the chosen mode
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, MAX_READING_SCALE } from '../ui/theme';
import { Button } from './Button';
import { Dialog } from './Dialog';

type Section = { heading: string; lines: string[] };

const THREE_KINGDOMS_RULES: Section[] = [
  {
    heading: '怎麼贏',
    lines: [
      '三個人各拿一方，吃光另外兩方就贏。',
      '棋子被吃光，或輪到你卻沒有棋可走，就出局。',
      '連續 60 步沒有人吃子就結算：還沒出局的人裡，吃最多顆的贏，一樣多就和棋。',
    ],
  },
  {
    heading: '開局',
    lines: [
      '棋盤有 9 排 5 行，棋子放在線的交叉點上。',
      '32 顆棋蓋著分在四個角落，中間的十字是空的。',
      '翻到哪一方的棋子，你就是哪一方。',
      '如果那一方已經有人了，下一輪再翻一次。',
      '每次輪到你，可以翻一顆棋、走一步，或吃一顆子。',
    ],
  },
  {
    heading: '三方的棋子',
    lines: [
      '綠方 12 顆：帥、將、兵 5、卒 5',
      '紅方 10 顆：仕、相、俥、傌、炮各 2',
      '黑方 10 顆：士、象、車、馬、包各 2',
    ],
  },
  {
    heading: '怎麼走',
    lines: [
      '帥將、俥車：直線走多遠都行，中間不能有棋子',
      '炮包：走法和車一樣，吃子要剛好隔一顆棋子',
      '傌馬：走日字，不會被絆馬腳',
      '相象：斜走兩步，不會被塞象眼',
      '仕士：斜走一步',
      '兵卒：前後左右走一步',
    ],
  },
  {
    heading: '吃子',
    lines: ['不分大小，走得到就能吃，兵也能吃車。', '還沒翻開的棋子不能吃。'],
  },
];

const CLASSIC_RULES: Section[] = [
  {
    heading: '怎麼贏',
    lines: ['吃光對手的棋子，或讓對手沒有棋可以走。'],
  },
  {
    heading: '開局',
    lines: ['第一個人翻到什麼顏色，就是那一方。', '每次輪到你，可以翻一顆棋、走一步，或吃一顆子。'],
  },
  {
    heading: '怎麼走',
    lines: ['每顆棋子都是前後左右走一格。'],
  },
  {
    heading: '吃子',
    lines: [
      '大的吃小的，一樣大也能吃。',
      '大小：帥將 > 仕士 > 相象 > 俥車 > 傌馬 > 炮包 > 兵卒',
      '兵卒能吃帥將，帥將不能吃兵卒。',
      '炮包要隔一顆棋子才能吃，什麼都能吃。',
    ],
  },
];

interface RulesDialogProps {
  modeId: string;
  /** What is different in this game, shown before the rules */
  note?: string;
  onClose: () => void;
}

export const RulesDialog: React.FC<RulesDialogProps> = ({ modeId, note, onClose }) => {
  const isThreeKingdoms = modeId === 'three-kingdoms';
  const sections = isThreeKingdoms ? THREE_KINGDOMS_RULES : CLASSIC_RULES;

  return (
    <Dialog
      title={isThreeKingdoms ? '三國暗棋玩法' : '經典暗棋玩法'}
      onClose={onClose}
      footer={<Button kind="primary" label="知道了" onPress={onClose} />}
    >
      {note && (
        <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.note}>
          {note}
        </Text>
      )}
      {sections.map(section => (
        <View key={section.heading} style={styles.section}>
          <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.heading}>
            {section.heading}
          </Text>
          {section.lines.map(line => (
            <Text maxFontSizeMultiplier={MAX_READING_SCALE} key={line} style={styles.line}>
              {line}
            </Text>
          ))}
        </View>
      ))}
    </Dialog>
  );
};

const styles = StyleSheet.create({
  note: { fontSize: 16, lineHeight: 25, color: COLORS.warning, marginBottom: 14 },
  section: { marginBottom: 14 },
  heading: { fontSize: 17, fontWeight: 'bold', color: COLORS.accent, marginBottom: 4 },
  line: { fontSize: 16, lineHeight: 25, color: COLORS.text },
});
