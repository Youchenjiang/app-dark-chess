/**
 * How to play, for the cards one swipes through
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Actor, Spot, Stage } from '../../components/Stage';
import { COLORS, MAX_FONT_SCALE, ONE_LINE } from '../../ui/theme';
import type { GameRules, PictureProps, RuleCard, SideColor } from '../types';
import { FENCED_SHOTS, FIRST_SMALLER_ROUND, LAST_ROUND } from './engine';
import { Piece } from './Piece';
import { sidesOf } from './sides';
import { UNITS } from './units';

/** The arena behind a scene, or as much of it as there is room for */
const Sand: React.FC<{ x: number; y: number; radius: number }> = ({ x, y, radius }) => (
  <>
    {[radius + 9, radius].map((half, i) => (
      <View
        key={half}
        style={[
          i === 0 ? styles.drop : styles.sand,
          { left: x - half, top: y - half, width: half * 2, height: half * 2, borderRadius: half },
        ]}
      />
    ))}
  </>
);

const Finger: React.FC = () => <View style={styles.finger} />;

/** Back with a finger, and off it goes */
const PullBack = ({ width, height, isPlaying }: PictureProps) => {
  const size = Math.min(50, height * 0.21);
  const x = width / 2;
  // All of the sand, with room below it to pull
  const radius = Math.min(width * 0.44, height * 0.36);
  const middle = radius + 10;
  const home: Spot = [x, middle + radius * 0.5];
  const back: Spot = [x, height - size / 2 - 5];
  const away: Spot = [x, middle - radius * 0.55];
  return (
    <View style={[styles.scene, { width, height }]}>
      <Sand x={x} y={middle} radius={radius} />
      <Stage {...{ width, height, isPlaying }} moments={3} still={1} style={styles.over}>
        {[0, 1, 2, 3].map(i => (
          <Actor key={i} at={[x, home[1] - size * 0.72 - i * 13]} size={8} comes={1}>
            <View style={styles.dot} />
          </Actor>
        ))}
        <Actor at={home} size={size}>
          <View style={[styles.place, { width: size, height: size, borderRadius: size / 2 }]} />
        </Actor>
        <Actor at={[home, back, away]} size={size}>
          <Piece word="將" color="red" size={size} />
        </Actor>
        <Actor at={[home, back, back]} size={30} goes={2}>
          <Finger />
        </Actor>
      </Stage>
    </View>
  );
};

/** Whoever is pushed over the edge is gone */
const KnockOff = ({ width, height, isPlaying }: PictureProps) => {
  const size = Math.min(50, height * 0.22);
  const radius = Math.min(width * 0.36, height / 2 - 10);
  const [x, y] = [width / 2 - size * 0.6, height / 2];
  const edge = x + radius;
  const target: Spot = [edge - size * 0.75, y];
  return (
    <View style={[styles.scene, { width, height }]}>
      <Sand x={x} y={y} radius={radius} />
      <Stage {...{ width, height, isPlaying }} moments={3} still={1} style={styles.over}>
        <Actor at={[target, target, [edge + size * 0.8, y]]} size={size} fades={2}>
          <Piece word="卒" color="black" size={size} />
        </Actor>
        <Actor
          at={[
            [x - size * 0.4, y],
            [target[0] - size, y],
            [target[0] - size * 0.7, y],
          ]}
          size={size}
        >
          <Piece word="將" color="red" size={size} />
        </Actor>
      </Stage>
    </View>
  );
};

/** Every kind, with what it is good at */
const Kinds = ({ width, height, isPlaying }: PictureProps) => {
  const row = height / UNITS.length;
  const size = Math.min(42, row - 5);
  const text = Math.min(190, width - size - 14);
  const left = (width - size - 12 - text) / 2;
  return (
    <Stage {...{ width, height, isPlaying }} moments={UNITS.length + 1} still={0}>
      {UNITS.map(({ word, skill, radius }, i) => {
        const y = (i + 0.5) * row;
        const across = Math.min(size, (size * radius) / 105);
        return (
          <React.Fragment key={word}>
            <Actor at={[left + size / 2, y]} size={across} grows={[i + 1]}>
              <Piece word={word} color="red" size={across} />
            </Actor>
            <Actor at={[left + size + 12 + text / 2, y]} size={text} height={row}>
              <Text
                {...ONE_LINE}
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[styles.skill, { width: text }]}
              >
                {skill}
              </Text>
            </Actor>
          </React.Fragment>
        );
      })}
    </Stage>
  );
};

/** One after the other goes, until one colour is left */
const lastOneOf = (sides: readonly SideColor[]) => {
  const LastOne: RuleCard['Picture'] = ({ width, height, isPlaying }) => {
    const radius = Math.min(width, height) / 2 - 10;
    const size = radius * 0.46;
    const [x, y] = [width / 2, height / 2];
    const rivals = sides.slice(1);
    return (
      <View style={[styles.scene, { width, height }]}>
        <Sand x={x} y={y} radius={radius} />
        <Stage
          {...{ width, height, isPlaying }}
          moments={rivals.length + 2}
          still={rivals.length + 1}
          style={styles.over}
        >
          {rivals.map((color, i) => {
            const side = i === 0 ? -1 : 1;
            const from: Spot = [x + side * radius * 0.52, y - radius * 0.35];
            return (
              <Actor
                key={color}
                at={[
                  ...Array.from({ length: i + 1 }, () => from),
                  [x + side * radius * 1.3, y - radius * 0.75],
                ]}
                size={size}
                goes={i + 1}
              >
                <Piece word="卒" color={color} size={size} />
              </Actor>
            );
          })}
          <Actor at={[x, y + radius * 0.3]} size={size * 1.25} grows={[rivals.length + 1]}>
            <Piece word="將" color={sides[0]} size={size * 1.25} />
          </Actor>
        </Stage>
      </View>
    );
  };
  return LastOne;
};

const DETAILS = [
  '開局先在自己那區排棋子',
  '大家都排好才看得到別人的',
  '拉得越遠，彈得越用力',
  `前 ${FENCED_SHOTS} 次出手有圍欄，不會掉`,
  '自己的棋子掉下去也算',
  '將自己也掉下去就不能再彈',
  `第 ${FIRST_SMALLER_ROUND} 輪起，沙場越來越小`,
  `${LAST_ROUND} 輪後，剩最多棋子的贏`,
  '誰先彈用抽的',
];

export const rules = (playerCount: number): GameRules => {
  const cards: RuleCard[] = [
    { line: '往後拉，放開就彈出去', spoken: '手指按住紅棋往後拉，放開後往前衝', Picture: PullBack },
    { line: '撞出沙場就沒了', spoken: '紅棋把黑棋撞出沙場', Picture: KnockOff },
    {
      line: '五種棋子各有本事',
      spoken: UNITS.map(({ word, skill }) => `${word}：${skill}`).join('。'),
      Picture: Kinds,
    },
    {
      line: '最後還有棋子就贏',
      spoken: '別人的棋子都掉下去，只剩紅棋',
      Picture: lastOneOf(sidesOf(playerCount)),
    },
  ];
  return { cards, details: DETAILS };
};

const styles = StyleSheet.create({
  scene: { overflow: 'hidden' },
  over: { position: 'absolute', left: 0, top: 0 },
  drop: { position: 'absolute', backgroundColor: '#B98A55' },
  sand: { position: 'absolute', backgroundColor: '#EDD3A0' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.boardFrame },
  place: { backgroundColor: 'rgba(90, 55, 20, 0.25)' },
  finger: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 3,
    borderColor: COLORS.accentText,
    backgroundColor: 'rgba(59, 42, 26, 0.45)',
  },
  skill: { fontSize: 18, color: COLORS.text },
});
