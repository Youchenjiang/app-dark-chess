/**
 * How to play, for the cards one swipes through
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, FACTION_INK, MAX_FONT_SCALE, ONE_LINE } from '../../ui/theme';
import type { GameRules, RuleCard } from '../types';
import { Die } from './Die';
import { HORSES, TURNS_PER_PLAYER } from './engine';
import { Horse, Horses } from './Horse';
import { Actor, Spot, Stage } from '../../components/Stage';

const SQUARES = 6;
/** Die and how far it takes one horse */
const DICE = [2, 3, 5];

const Square: React.FC<{ size: number; height?: number; name?: string }> = ({
  size,
  height = size,
  name,
}) => (
  <View style={[styles.square, { width: size, height }, !!name && styles.station]}>
    {name && (
      <Text allowFontScaling={false} style={styles.stationName}>
        {name}
      </Text>
    )}
  </View>
);

/** Three dice, and a horse for each */
const Throw: RuleCard['Picture'] = ({ width, height, isPlaying }) => {
  const die = Math.floor(height * 0.2);
  const row = (height - die - 12) / DICE.length;
  const square = Math.floor(Math.min(row - 6, (width - 15) / SQUARES));
  const step = square + 3;
  const left = (width - step * SQUARES + 3) / 2;
  const spotOf = (place: number, i: number): Spot => [
    left + place * step + square / 2,
    die + 12 + (i + 0.5) * row,
  ];
  return (
    <Stage {...{ width, height, isPlaying }} moments={DICE.length + 1} still={0}>
      {DICE.map((value, i) => (
        <React.Fragment key={value}>
          <Actor at={[width / 2 + (i - 1) * (die + 14), die / 2]} size={die} grows={[i + 1]}>
            <Die value={value} size={die} ink={FACTION_INK.red} />
          </Actor>
          {Array.from({ length: SQUARES }, (_, place) => (
            <Actor key={place} at={spotOf(place, i)} size={square}>
              <Square size={square} />
            </Actor>
          ))}
          <Actor at={spotOf(value, i)} size={14}>
            <View style={styles.dot} />
          </Actor>
          <Actor
            at={DICE.concat(0).map((_, moment) => spotOf(moment > i ? value : 0, i))}
            size={square * 0.84}
          >
            <Horse color="red" size={square * 0.84} />
          </Actor>
        </React.Fragment>
      ))}
    </Stage>
  );
};

/** The one that is hit goes all the way back */
const Hit: RuleCard['Picture'] = ({ width, height, isPlaying }) => {
  const square = Math.floor(Math.min(58, (width - 9) / 4));
  const step = square + 3;
  const left = (width - step * 4 + 3) / 2;
  const top = height * 0.28;
  const spotOf = (place: number): Spot => [left + place * step + square / 2, top];
  const start: Spot = [width / 2 - square * 0.8, height * 0.78];
  const horse = square * 0.84;
  return (
    <Stage {...{ width, height, isPlaying }} moments={3} still={0}>
      {[0, 1, 2, 3].map(place => (
        <Actor key={place} at={spotOf(place)} size={square}>
          <Square size={square} />
        </Actor>
      ))}
      <Actor at={start} size={square}>
        <View style={[styles.start, { width: square, height: square, borderRadius: square / 2 }]} />
      </Actor>
      <Actor at={[start[0] + square * 1.35, start[1]]} size={square * 1.6} height={30}>
        <Caption text="起點" />
      </Actor>
      <Actor at={spotOf(2)} size={square} goes={1}>
        <View
          style={[styles.capture, { width: square, height: square, borderRadius: square / 2 }]}
        />
      </Actor>
      <Actor at={[spotOf(0), spotOf(2)]} size={horse}>
        <Horse color="red" size={horse} />
      </Actor>
      <Actor at={[spotOf(2), spotOf(2), start]} size={horse}>
        <Horse color="black" size={horse} />
      </Actor>
    </Stage>
  );
};

/** Two on one square stop everybody else, and a station holds them all */
const Safe: RuleCard['Picture'] = ({ width, height, isPlaying }) => {
  const square = Math.floor(Math.min(54, (width * 0.56 - 6) / 3.3));
  const step = square + 3;
  const scene = step * 3 - 3 + square * 0.3;
  const guest = square * 0.6;
  const horse = square * 0.84;
  const spotOf = (place: number, row: number): Spot => [
    place * step + square / 2,
    height * (row === 0 ? 0.27 : 0.73),
  ];
  const station: Spot = [spotOf(2, 1)[0] + square * 0.15, height * 0.7];
  return (
    <View style={styles.cases}>
      <Stage width={scene} height={height} isPlaying={isPlaying} moments={4} still={0}>
        {[0, 1].flatMap(row =>
          [0, 1, 2].map(place => (
            <Actor key={`${row}-${place}`} at={spotOf(place, row)} size={square}>
              {row + place < 3 && <Square size={square} />}
            </Actor>
          ))
        )}
        <Actor at={station} size={square * 1.3} height={square * 1.7}>
          <Square size={square * 1.3} height={square * 1.7} name="驛" />
        </Actor>
        <Actor at={spotOf(2, 0)} size={horse}>
          <Horses color="black" size={horse} count={2} />
        </Actor>
        <Actor at={[spotOf(0, 0), spotOf(1, 0), spotOf(0, 0)]} size={horse}>
          <Horse color="red" size={horse} />
        </Actor>
        <Actor at={[station[0] + square * 0.27, station[1] + square * 0.3]} size={guest}>
          <Horse color="black" size={guest} />
        </Actor>
        <Actor
          at={[
            spotOf(0, 1),
            spotOf(0, 1),
            spotOf(0, 1),
            [station[0] - square * 0.27, station[1] + square * 0.3],
          ]}
          size={guest}
        >
          <Horse color="red" size={guest} />
        </Actor>
      </Stage>
      <View style={[styles.captions, { height }]}>
        <Caption text="過不去" />
        <Caption text="撞不到" />
      </View>
    </View>
  );
};

const Finish: RuleCard['Picture'] = ({ width, height, isPlaying }) => {
  const horse = Math.floor(Math.min(48, (width - 90) / HORSES));
  const home = { width: HORSES * (horse + 8) + 24, height: horse + 58 };
  const top = height * 0.4;
  const spotOf = (i: number, y: number): Spot => [
    width / 2 + (i - (HORSES - 1) / 2) * (horse + 8),
    y,
  ];
  return (
    <Stage {...{ width, height, isPlaying }} moments={HORSES + 1} rest={120} still={2}>
      <Actor at={[width / 2, top]} size={home.width} height={home.height}>
        <View style={[styles.home, home]}>
          <Text allowFontScaling={false} style={styles.homeName}>
            終點
          </Text>
        </View>
      </Actor>
      {Array.from({ length: HORSES }, (_, i) => (
        <Actor
          key={i}
          at={Array.from({ length: HORSES + 1 }, (__, moment) =>
            spotOf(i, moment > i ? top + 16 : height - horse * 0.6)
          )}
          size={horse}
        >
          <Horse color="red" size={horse} />
        </Actor>
      ))}
    </Stage>
  );
};

const CARDS: RuleCard[] = [
  {
    line: '一顆骰子走一匹',
    spoken: '骰子是二、三、五，三匹馬各走二、三、五步',
    Picture: Throw,
  },
  { line: '撞回落單的馬，再擲一次', spoken: '紅馬走到黑馬那格，黑馬回起點', Picture: Hit },
  {
    line: '疊起來或進驛站就安全',
    spoken: '兩匹疊在一起撞不到，別人也過不去；驛站裡誰都不會被撞',
    Picture: Safe,
  },
  { line: '四匹先到終點就贏', spoken: '四匹紅馬都到終點', Picture: Finish },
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

const Caption: React.FC<{ text: string }> = ({ text }) => (
  <Text {...ONE_LINE} maxFontSizeMultiplier={MAX_FONT_SCALE} style={styles.caption}>
    {text}
  </Text>
);

const styles = StyleSheet.create({
  cases: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  captions: { justifyContent: 'space-around' },
  caption: { fontSize: 18, color: COLORS.text },
  square: {
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.board,
  },
  station: { justifyContent: 'flex-start', paddingTop: 3, backgroundColor: '#94683B' },
  stationName: {
    fontSize: 22,
    lineHeight: 29,
    fontWeight: 'bold',
    color: '#F5DFB6',
    includeFontPadding: false,
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: COLORS.accentText,
    backgroundColor: COLORS.move,
  },
  capture: { borderWidth: 3, borderColor: COLORS.capture },
  start: { borderWidth: 2, borderStyle: 'dashed', borderColor: COLORS.line },
  home: {
    alignItems: 'center',
    paddingTop: 6,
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
