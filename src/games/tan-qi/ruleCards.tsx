/**
 * How to play, for the cards one swipes through
 */

import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Actor, Spot, Stage } from '../../components/Stage';
import { COLORS, MAX_FONT_SCALE, ONE_LINE } from '../../ui/theme';
import type { GameRules, PictureProps, RuleCard, SideColor } from '../types';
import { FENCED_SHOTS, FIRST_SMALLER_ROUND, LAST_ROUND } from './engine';
import { Ground, circle } from './Ground';
import { TILT } from './layout';
import { Piece, boxOf } from './Piece';
import { sidesOf } from './sides';
import { MOST_OF_A_KIND, UNITS } from './units';

const ARROW = require('./images/arrow.png');

/** Whoever goes with an elephant, a soldier, and so on */
const [GENERAL, , ELEPHANT, , SOLDIER] = [0, 1, 2, 3, 4];

/** The arena behind a scene, or as much of it as there is room for */
const Sand: React.FC<{ x: number; y: number; radius: number }> = ({ x, y, radius }) => (
  <Ground at={[x, y]} reach={radius * 1.1}>
    <View style={[circle(radius * 1.1, radius * 1.08), styles.bank]} />
    <View style={[circle(radius * 1.1, radius), styles.sand]} />
  </Ground>
);

const Finger: React.FC = () => <View style={styles.finger} />;

interface FigureProps {
  /** As in Actor; the spot is the one it stands on */
  at: React.ComponentProps<typeof Actor>['at'];
  kind: number;
  color: SideColor;
  unit: number;
  isFacingLeft?: boolean;
}
const Figure: React.FC<
  FigureProps & Pick<React.ComponentProps<typeof Actor>, 'fades' | 'goes' | 'grows'>
> = ({ at, unit, goes, fades, grows, ...look }) => {
  const { width, height } = boxOf(unit);
  return (
    <Actor at={at} size={width} height={height} {...{ goes, fades, grows }}>
      <Piece {...look} unit={unit} />
    </Actor>
  );
};

/** Back with a finger, and off it goes */
const PullBack = ({ width, height, isPlaying }: PictureProps) => {
  const x = width / 2;
  // All of the sand, with room below it to pull
  const radius = Math.min(width * 0.46, height * 0.46);
  const unit = Math.min(0.24, height / 900);
  const middle = height * 0.08 + radius * TILT;
  const home: Spot = [x, middle + radius * 0.4 * TILT];
  const back: Spot = [x, height - 20];
  const away: Spot = [x, middle - radius * 0.35 * TILT];
  return (
    <View style={[styles.scene, { width, height }]}>
      <Sand x={x} y={middle} radius={radius} />
      <Stage {...{ width, height, isPlaying }} moments={3} still={1} style={styles.over}>
        <Figure at={[home, home, away]} kind={GENERAL} color="red" unit={unit} />
        {[1, 2, 3, 4].map(i => (
          <Actor
            key={i}
            at={[x, home[1] + ((back[1] - home[1]) * i) / 5.4]}
            size={6}
            {...(isPlaying ? { goes: 2 } : { comes: 1 })}
          >
            <View style={styles.dot} />
          </Actor>
        ))}
        <Actor at={[x, home[1] - 170 * unit]} size={30} goes={2}>
          <Image source={ARROW} fadeDuration={0} resizeMode="stretch" style={styles.arrow} />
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
  const unit = Math.min(0.24, height / 900);
  const radius = Math.min(width * 0.36, height * 0.56);
  const [x, y] = [width / 2 - 100 * unit, height * 0.56];
  const edge = x + radius;
  const target: Spot = [edge - 100 * unit, y];
  return (
    <View style={[styles.scene, { width, height }]}>
      <Sand x={x} y={y} radius={radius} />
      <Stage {...{ width, height, isPlaying }} moments={3} still={1} style={styles.over}>
        <Figure
          at={[target, target, [edge + 170 * unit, y]]}
          kind={SOLDIER}
          color="black"
          unit={unit}
          isFacingLeft
          fades={2}
        />
        <Figure
          at={[
            [x - radius * 0.5, y],
            [target[0] - 175 * unit, y],
            [target[0] - 110 * unit, y],
          ]}
          kind={ELEPHANT}
          color="red"
          unit={unit}
        />
      </Stage>
    </View>
  );
};

/** Every kind, with what it is good at */
const Kinds = ({ width, height, isPlaying }: PictureProps) => {
  const row = height / UNITS.length;
  const unit = Math.min(0.17, row / 370);
  const size = 330 * unit;
  const text = Math.min(230, width - size - 10);
  const left = (width - size - 8 - text) / 2;
  return (
    <Stage {...{ width, height, isPlaying }} moments={UNITS.length + 1} still={0}>
      {UNITS.map(({ word, skill }, i) => {
        const y = (i + 0.5) * row;
        return (
          <React.Fragment key={word}>
            <Figure
              at={[left + size / 2, y + 95 * unit]}
              kind={i}
              color="red"
              unit={unit}
              grows={[i + 1]}
            />
            <Actor at={[left + size + 8 + text / 2, y]} size={text} height={row}>
              <Text
                {...ONE_LINE}
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[styles.skill, { width: text }]}
              >
                <Text style={styles.word}>{word}</Text>
                {`　${skill}`}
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
    const radius = Math.min(width * 0.42, height * 0.58);
    const unit = Math.min(0.24, height / 900);
    const [x, y] = [width / 2, height * 0.56];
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
            const from: Spot = [x + side * radius * 0.55, y - radius * 0.25 * TILT];
            return (
              <Figure
                key={color}
                at={[
                  ...Array.from({ length: i + 1 }, () => from),
                  [x + side * radius * 1.25, y - radius * 0.45 * TILT],
                ]}
                kind={SOLDIER}
                color={color}
                unit={unit}
                isFacingLeft={side === 1}
                goes={i + 1}
              />
            );
          })}
          <Figure
            at={[x, y + radius * 0.4 * TILT]}
            kind={GENERAL}
            color={sides[0]}
            unit={unit * 1.15}
            grows={[rivals.length + 1]}
          />
        </Stage>
      </View>
    );
  };
  return LastOne;
};

const DETAILS = [
  '開局先選五顆，站到圈圈裡',
  `同一種最多帶 ${MOST_OF_A_KIND} 顆`,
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
    { line: '撞出沙場就沒了', spoken: '紅象把黑卒撞出沙場', Picture: KnockOff },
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
  bank: { backgroundColor: '#B98A55' },
  sand: { backgroundColor: '#EDD3A0' },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.boardFrame },
  arrow: { width: 34, height: 24, transform: [{ rotate: '-90deg' }] },
  finger: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 3,
    borderColor: COLORS.accentText,
    backgroundColor: 'rgba(59, 42, 26, 0.45)',
  },
  skill: { fontSize: 17, color: COLORS.text },
  word: { fontWeight: 'bold' },
});
