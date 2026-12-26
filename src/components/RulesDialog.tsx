/**
 * RulesDialog - How to play the chosen mode: pictures first, exact rules behind a tap
 */

import React, { useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { COLORS, MAX_FONT_SCALE, MAX_READING_SCALE, ONE_LINE } from '../ui/theme';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { Icon, IconName } from './IconButton';
import { Move, MoveDiagram } from './MoveDiagram';
import { SampleDisc } from './PieceDisc';

const STEP: Move['moves'] = [
  [2, 1],
  [2, 3],
  [1, 2],
  [3, 2],
];
const LINE: Move['moves'] = [...STEP, [2, 0], [2, 4], [0, 2], [4, 2]];
/** Up to the piece it jumps over */
const CANNON = { screen: [3, 2], target: [4, 2] } satisfies Partial<Move>;

const THREE_KINGDOMS_MOVES: Move[] = [
  { name: '帥將俥車', glyph: '俥', color: 'red', moves: LINE, spoken: '直線走多遠都行' },
  {
    name: '炮包跳吃',
    glyph: '炮',
    color: 'red',
    moves: LINE.filter(([col]) => col < 3),
    ...CANNON,
    spoken: '直線走多遠都行，吃子要剛好隔一顆棋',
  },
  {
    name: '傌馬',
    glyph: '馬',
    color: 'black',
    moves: [
      [1, 0],
      [3, 0],
      [0, 1],
      [4, 1],
      [0, 3],
      [4, 3],
      [1, 4],
      [3, 4],
    ],
    spoken: '走日字，不會被擋',
  },
  {
    name: '相象',
    glyph: '象',
    color: 'black',
    moves: [
      [0, 0],
      [4, 0],
      [0, 4],
      [4, 4],
    ],
    spoken: '斜走兩步，不會被擋',
  },
  {
    name: '仕士',
    glyph: '仕',
    color: 'red',
    moves: [
      [1, 1],
      [3, 1],
      [1, 3],
      [3, 3],
    ],
    spoken: '斜走一步',
  },
  { name: '兵卒', glyph: '兵', color: 'green', moves: STEP, spoken: '前後左右走一步' },
];

const CLASSIC_MOVES: Move[] = [
  { name: '走一步', glyph: '俥', color: 'red', moves: STEP, spoken: '前後左右走一步' },
  {
    name: '炮包隔一顆吃',
    glyph: '炮',
    color: 'red',
    moves: STEP.filter(([col]) => col < 3),
    ...CANNON,
    spoken: '走一步，吃子要剛好隔一顆棋',
  },
];

/** Classic pieces from strongest to weakest */
const RANKS = ['帥', '仕', '相', '俥', '傌', '炮', '兵'];

interface Rules {
  short: string[];
  moves: Move[];
  more: string[];
}

const RULES: Record<string, Rules> = {
  'three-kingdoms': {
    short: ['走得到就能吃，不分大小'],
    moves: THREE_KINGDOMS_MOVES,
    more: [
      '吃光另外兩方就贏',
      '連續 60 步沒人吃子：吃最多的贏，一樣多和棋',
      '沒棋子或沒棋可走就出局',
      '翻到別人的陣營，下輪再翻',
      '蓋著的棋不能吃',
      '點上方的陣營，看哪些棋被吃了',
      '馬和象不會被擋',
      '綠 12 顆：帥、將、兵 5、卒 5',
      '紅 10 顆：仕相俥傌炮各 2',
      '黑 10 顆：士象車馬包各 2',
    ],
  },
  classic: {
    short: ['大吃小，一樣大也能吃', '兵吃帥，帥不吃兵'],
    moves: CLASSIC_MOVES,
    more: [
      '吃光對手，或對手沒棋可走就贏',
      '第一個翻到的顏色就是你的',
      '炮包什麼都能吃',
      '蓋著的棋不能吃',
      '點上方的陣營，看哪些棋被吃了',
    ],
  },
};

const ICON_NAMES: [IconName, string][] = [
  ['home', '選單'],
  ['restart', '重來'],
  ['undo', '悔棋'],
  ['bulb', '提示'],
];

interface RulesDialogProps {
  mode: { id: string; name: string };
  /** What is different in this game, shown before the rules */
  note?: string;
  /** Say what the pictures above the board are */
  showsIcons?: boolean;
  onClose: () => void;
}

export const RulesDialog: React.FC<RulesDialogProps> = ({
  mode,
  note,
  showsIcons = false,
  onClose,
}) => {
  const [showsMore, setShowsMore] = useState(false);
  const { short, moves, more } = RULES[mode.id];
  // Three boards beside each other, and all seven ranks, also on a narrow phone
  const width = Math.min(useWindowDimensions().width - 80, 380);
  const cell = moves.length > 2 ? Math.min(17, Math.floor((width - 18) / 15)) : 20;
  const rankSize = Math.min(27, Math.floor((width - 72) / 7));

  return (
    <Dialog
      title={mode.name}
      onClose={onClose}
      footer={<Button kind="primary" label="知道了" onPress={onClose} />}
    >
      <View style={styles.rules}>
        {note && (
          <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.note}>
            {note}
          </Text>
        )}
        <View style={styles.moves}>
          {moves.map(move => (
            <MoveDiagram key={move.name} move={move} cell={cell} />
          ))}
        </View>
        {mode.id === 'classic' && (
          <View
            accessible
            accessibilityLabel="從大到小：帥將、仕士、相象、俥車、傌馬、炮包、兵卒"
            style={styles.ranks}
          >
            {RANKS.map((glyph, i) => (
              <React.Fragment key={glyph}>
                {i > 0 && <Icon name="next" size={10} color={COLORS.textMuted} />}
                <SampleDisc type="King" color="red" glyph={glyph} size={rankSize} />
              </React.Fragment>
            ))}
          </View>
        )}
        {short.map(line => (
          <Text maxFontSizeMultiplier={MAX_READING_SCALE} key={line} style={styles.short}>
            {line}
          </Text>
        ))}
        {showsIcons && (
          <View style={styles.icons}>
            {ICON_NAMES.map(([icon, name]) => (
              <View key={icon} style={styles.icon}>
                <Icon name={icon} size={22} />
                <Text {...ONE_LINE} maxFontSizeMultiplier={MAX_FONT_SCALE} style={styles.iconName}>
                  {name}
                </Text>
              </View>
            ))}
          </View>
        )}
        {showsMore ? (
          <View>
            {more.map(line => (
              <Text maxFontSizeMultiplier={MAX_READING_SCALE} key={line} style={styles.more}>
                {line}
              </Text>
            ))}
          </View>
        ) : (
          <Button label="勝負和細節" onPress={() => setShowsMore(true)} />
        )}
      </View>
    </Dialog>
  );
};

const styles = StyleSheet.create({
  rules: { gap: 12 },
  note: { fontSize: 15, textAlign: 'center', color: COLORS.warning },
  moves: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: 9,
    rowGap: 12,
  },
  ranks: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 1 },
  short: { fontSize: 17, fontWeight: 'bold', textAlign: 'center', color: COLORS.text },
  icons: { flexDirection: 'row' },
  icon: { flex: 1, alignItems: 'center', gap: 2 },
  iconName: { fontSize: 13, color: COLORS.textMuted },
  more: { fontSize: 16, lineHeight: 26, color: COLORS.text },
});
