/**
 * How to play, for the cards one swipes through
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Icon } from '../../components/IconButton';
import { Actor, Spot, Stage } from '../../components/Stage';
import { COLORS, MAX_FONT_SCALE, ONE_LINE } from '../../ui/theme';
import type { GameRules, RuleCard } from '../types';
import { ArmyPiece } from './ArmyPiece';
import { QUIET_LIMIT } from './engine';
import { BOMB, FLAG, MINE, SAPPER } from './pieces';

const RANKS = '123456789';

/** Every rank from the highest to the lowest, read like words on a page */
const Ranks: RuleCard['Picture'] = ({ width, height, isPlaying }) => {
  const [across, down] = [width / 3, height / 3];
  const piece = { width: Math.floor(across - 26), height: Math.floor(down - 18) };
  const spotOf = (i: number): Spot => [
    (i % 3) * across + across / 2 + 6,
    (Math.floor(i / 3) + 0.5) * down,
  ];
  return (
    <Stage {...{ width, height, isPlaying }} moments={RANKS.length} rest={40} still={0}>
      {[...RANKS].slice(1).map((kind, i) => {
        const [x, y] = spotOf(i + 1);
        return (
          <Actor key={kind} at={[x - across / 2, y]} size={18}>
            <Icon name="next" size={18} color={COLORS.textMuted} />
          </Actor>
        );
      })}
      {[...RANKS].map((kind, i) => (
        <Actor key={kind} at={spotOf(i)} size={piece.width} height={piece.height} grows={[i]}>
          <ArmyPiece side={0} kind={kind} {...piece} />
        </Actor>
      ))}
    </Stage>
  );
};

/** What takes a mine, and what a bomb does */
const Special: RuleCard['Picture'] = ({ width, height, isPlaying }) => {
  const piece = { width: Math.floor(width * 0.28), height: Math.floor(height * 0.28) };
  const [left, right] = [width * 0.2, width * 0.8];
  const [top, bottom] = [height * 0.27, height * 0.73];
  const actor = { size: piece.width, height: piece.height };
  const near = right - piece.width * 0.6;
  return (
    <Stage {...{ width, height, isPlaying }} moments={4} still={0}>
      {[top, bottom].map((y, i) => (
        <Actor key={y} at={[width / 2, y]} size={28} goes={i === 0 ? 1 : 3}>
          <Icon name="next" size={28} color={COLORS.textMuted} />
        </Actor>
      ))}
      <Actor at={[right, top]} {...actor} goes={1}>
        <ArmyPiece side={1} kind={MINE} {...piece} />
      </Actor>
      <Actor
        at={[
          [left, top],
          [right, top],
        ]}
        {...actor}
      >
        <ArmyPiece side={0} kind={SAPPER} {...piece} />
      </Actor>
      <Actor at={[right, bottom]} {...actor} goes={3}>
        <ArmyPiece side={1} kind="1" {...piece} />
      </Actor>
      <Actor
        at={[
          [left, bottom],
          [left, bottom],
          [near, bottom],
        ]}
        {...actor}
        goes={3}
      >
        <ArmyPiece side={0} kind={BOMB} {...piece} />
      </Actor>
    </Stage>
  );
};

const Caption: React.FC<{ children: string }> = ({ children }) => (
  <Text {...ONE_LINE} maxFontSizeMultiplier={MAX_FONT_SCALE} style={styles.caption}>
    {children}
  </Text>
);

/** Safe in a camp, stuck in a headquarters, and far along a railway */
const Places: RuleCard['Picture'] = ({ width, height, isPlaying }) => {
  const scene = Math.floor(width * 0.5);
  const row = height / 3;
  const camp = Math.floor(Math.min(row * 0.86, 62));
  const piece = { width: Math.floor(scene * 0.26), height: Math.floor(row * 0.4) };
  const actor = { size: piece.width, height: piece.height };
  const end = scene - camp / 2 - 4;
  const heightOf = (i: number) => (i + 0.5) * row;
  return (
    <View style={[styles.places, { width }]}>
      <Stage width={scene} height={height} isPlaying={isPlaying} moments={6} still={0}>
        <Actor at={[end, heightOf(0)]} size={camp}>
          <View style={[styles.camp, { width: camp, height: camp, borderRadius: camp / 2 }]} />
        </Actor>
        <Actor at={[end, heightOf(0)]} {...actor}>
          <ArmyPiece side={0} kind="9" {...piece} />
        </Actor>
        <Actor
          at={[
            [piece.width * 0.6, heightOf(0)],
            [end - camp / 2 - piece.width / 2 - 2, heightOf(0)],
            [piece.width * 0.6, heightOf(0)],
          ]}
          {...actor}
        >
          <ArmyPiece side={1} kind="1" {...piece} />
        </Actor>

        <Actor at={[end, heightOf(1)]} size={camp} height={camp * 0.8}>
          <View style={[styles.base, { width: camp, height: camp * 0.8 }]} />
        </Actor>
        <Actor
          at={[0, 0, 0, 1].map((isIn): Spot => [isIn ? end : piece.width * 0.6, heightOf(1)])}
          {...actor}
        >
          <ArmyPiece side={0} kind="5" {...piece} />
        </Actor>

        <Actor at={[scene / 2, heightOf(2)]} size={scene - 4} height={9}>
          <View style={[styles.rail, { width: scene - 4 }]}>
            <View style={styles.railLight} />
          </View>
        </Actor>
        <Actor
          at={[0, 0, 0, 0, 1].map(
            (isFar): Spot => [isFar ? scene - piece.width * 0.6 : piece.width * 0.6, heightOf(2)]
          )}
          {...actor}
        >
          <ArmyPiece side={0} kind="3" {...piece} />
        </Actor>
      </Stage>
      <View style={[styles.captions, { height }]}>
        <Caption>行營：吃不到</Caption>
        <Caption>大本營：不能走</Caption>
        <Caption>鐵路：不限步</Caption>
      </View>
    </View>
  );
};

/** With its flag, a side loses everything */
const Flag: RuleCard['Picture'] = ({ width, height, isPlaying }) => {
  const piece = { width: Math.floor(width * 0.27), height: Math.floor(height * 0.28) };
  const actor = { size: piece.width, height: piece.height };
  const [left, right] = [width * 0.18, width * 0.82];
  return (
    <Stage {...{ width, height, isPlaying }} moments={4} still={0}>
      <Actor at={[width / 2, height * 0.27]} size={30} goes={1}>
        <Icon name="next" size={30} color={COLORS.textMuted} />
      </Actor>
      <Actor at={[right, height * 0.27]} {...actor} goes={1}>
        <ArmyPiece side={1} kind={FLAG} {...piece} />
      </Actor>
      {['2', '4'].map((kind, i) => (
        <Actor
          key={kind}
          at={[right - i * (piece.width + 10), height * 0.75]}
          {...actor}
          goes={i + 2}
        >
          <ArmyPiece side={1} kind={kind} {...piece} />
        </Actor>
      ))}
      <Actor
        at={[
          [left, height * 0.27],
          [right, height * 0.27],
        ]}
        {...actor}
      >
        <ArmyPiece side={0} kind="8" {...piece} />
      </Actor>
    </Stage>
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
  places: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  captions: { flex: 1, justifyContent: 'space-around' },
  caption: { fontSize: 17, color: COLORS.text },
  camp: { borderWidth: 3, borderColor: COLORS.boardLine, backgroundColor: '#F8E9CB' },
  base: { borderRadius: 6, borderWidth: 2, borderColor: '#5B3516', backgroundColor: '#8C5A2B' },
  rail: { height: 9, justifyContent: 'center', backgroundColor: '#5B3516' },
  railLight: { height: 3, backgroundColor: '#F1DDB5' },
});
