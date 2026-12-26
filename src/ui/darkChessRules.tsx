/**
 * How to play dark chess, for the cards one swipes through
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Icon } from '../components/IconButton';
import { Move, MoveDiagram } from '../components/MoveDiagram';
import { SampleDisc } from '../components/PieceDisc';
import { ReachPicture } from '../components/ReachPicture';
import { WinnerPicture } from '../components/WinnerPicture';
import type { FactionColor } from '../core/types';
import type { GameRules, RuleCard } from '../games/types';
import { COLORS } from './theme';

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
  { name: '帥將', glyph: '帥', color: 'green', moves: LINE, spoken: '直線走多遠都行' },
  { name: '俥車', glyph: '俥', color: 'red', moves: LINE, spoken: '直線走多遠都行' },
  {
    name: '炮包',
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

/** Between the two pictures, the word in the middle included */
const TURN_GAPS = 60;

/** A piece being turned over, or one that takes a step */
const turn = (color: FactionColor): RuleCard => ({
  line: '翻一顆，或走一顆',
  spoken: '輪到你時，翻開一顆蓋著的棋，或走一顆自己的棋',
  Picture: ({ width, height }) => {
    const size = Math.floor(Math.min(height / 3.4, width / 4.5));
    const cell = Math.floor(Math.min(height / 6.5, (width - size - TURN_GAPS) / 5));
    return (
      <View style={styles.row}>
        <View style={styles.column}>
          <SampleDisc type="King" color="black" size={size} />
          <Icon name="down" size={24} color={COLORS.textMuted} />
          <SampleDisc type="King" color="red" glyph="俥" size={size} />
        </View>
        <Text allowFontScaling={false} style={styles.or}>
          或
        </Text>
        <MoveDiagram
          hidesName
          cell={cell}
          move={{ name: '', glyph: '兵', color, moves: STEP, spoken: '' }}
        />
      </View>
    );
  },
});

const takes: RuleCard = {
  line: '走得到就能吃，不分大小',
  spoken: '兵可以吃旁邊的俥；蓋著的棋不能吃',
  Picture: ({ height }) => (
    <MoveDiagram
      hidesName
      cell={Math.floor(height / 5.2)}
      move={{
        name: '',
        glyph: '兵',
        color: 'green',
        moves: [
          [2, 3],
          [1, 2],
        ],
        screen: [3, 2],
        target: [2, 1],
        taken: { glyph: '俥', color: 'red' },
        spoken: '',
      }}
    />
  ),
};

interface Disc {
  glyph: string;
  color: FactionColor;
}
const drawDisc = (disc: Disc) => {
  const draw = (size: number) => <SampleDisc type="King" {...disc} size={size} />;
  return draw;
};
const wins = (line: string, winner: Disc, others: Disc[]): RuleCard => ({
  line,
  spoken: line,
  Picture: ({ height }) => (
    <WinnerPicture height={height} winner={drawDisc(winner)} others={others.map(drawDisc)} />
  ),
});

/** Classic pieces from strongest to weakest, on two rows */
const RANKS = [
  ['帥', '仕', '相', '俥'],
  ['傌', '炮', '兵'],
];
const Ranks: RuleCard['Picture'] = ({ width }) => {
  const size = Math.floor((width - 66) / 4);
  return (
    <View style={styles.ranks}>
      {RANKS.map((row, i) => (
        <View key={i} style={styles.tight}>
          {row.map((glyph, j) => (
            <React.Fragment key={glyph}>
              {i + j > 0 && <Icon name="next" size={16} color={COLORS.textMuted} />}
              <SampleDisc type="King" color="red" glyph={glyph} size={size} />
            </React.Fragment>
          ))}
        </View>
      ))}
    </View>
  );
};

const PawnAndKing: RuleCard['Picture'] = ({ height }) => {
  const size = Math.floor(height / 2.6);
  return (
    <View style={styles.row}>
      <SampleDisc type="Pawn" color="red" glyph="兵" size={size} />
      <Icon name="next" size={32} color={COLORS.capture} />
      <SampleDisc type="King" color="black" glyph="將" size={size} />
    </View>
  );
};

const Cannon: RuleCard['Picture'] = ({ height }) => (
  <MoveDiagram
    hidesName
    cell={Math.floor(height / 5.2)}
    move={{
      name: '',
      glyph: '炮',
      color: 'red',
      moves: STEP.filter(([col]) => col < 3),
      ...CANNON,
      spoken: '',
    }}
  />
);

export const DARK_CHESS_RULES: Record<string, GameRules> = {
  'three-kingdoms': {
    cards: [
      turn('green'),
      {
        line: '點棋子，看怎麼走',
        Picture: size => <ReachPicture moves={THREE_KINGDOMS_MOVES} {...size} />,
      },
      takes,
      wins('吃光另外兩方就贏', { glyph: '帥', color: 'green' }, [
        { glyph: '俥', color: 'red' },
        { glyph: '馬', color: 'black' },
      ]),
    ],
    details: [
      '翻到別人的陣營，下輪再翻',
      '蓋著的棋不能吃',
      '炮包要剛好隔一顆棋才能吃',
      '馬和象不會被擋',
      '沒棋子或沒棋可走就出局',
      '60 步沒人吃子，吃最多的贏',
      '吃得一樣多就和棋',
    ],
  },
  classic: {
    cards: [
      turn('red'),
      {
        line: '大吃小，一樣大也能吃',
        spoken: '從大到小：帥將、仕士、相象、俥車、傌馬、炮包、兵卒',
        Picture: Ranks,
      },
      { line: '兵吃帥，帥不吃兵', spoken: '兵卒可以吃帥將', Picture: PawnAndKing },
      {
        line: '炮要隔一顆才能吃',
        spoken: '炮包吃子要剛好隔一顆棋，什麼都能吃',
        Picture: Cannon,
      },
      wins('吃光對手就贏', { glyph: '帥', color: 'red' }, [{ glyph: '將', color: 'black' }]),
    ],
    details: [
      '第一顆翻到的顏色就是你的',
      '蓋著的棋不能吃',
      '炮包什麼都能吃',
      '對手沒棋可走，也算你贏',
      '60 步沒人吃子就和棋',
    ],
  },
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  column: { alignItems: 'center', gap: 8 },
  or: { fontSize: 20, color: COLORS.textMuted },
  ranks: { gap: 14 },
  tight: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2 },
});
