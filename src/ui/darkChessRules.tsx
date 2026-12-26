/**
 * How to play dark chess, for the cards one swipes through
 */

import React from 'react';
import { Icon } from '../components/IconButton';
import { Dot, GridStage, Move, MoveScene, Prey } from '../components/MoveScene';
import { SampleDisc } from '../components/PieceDisc';
import { ReachPicture } from '../components/ReachPicture';
import { Actor, Spot, Stage } from '../components/Stage';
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

/** A strip of the board, three places high */
const stripCell = (width: number, height: number) =>
  Math.floor(Math.min(width / 5, height / 3, 64));

/** A piece is turned over, then one takes a step */
const turn = (color: FactionColor): RuleCard => ({
  line: '翻一顆，或走一顆',
  spoken: '輪到你時，翻開一顆蓋著的棋，或走一顆自己的棋',
  Picture: ({ width, height, isPlaying }) => {
    const cell = stripCell(width, height);
    const size = cell * 0.96;
    const steps: Spot[] = [
      [3, 0],
      [3, 2],
      [4, 1],
      [2, 1],
    ];
    return (
      <GridStage {...{ cell, isPlaying }} columns={5} rows={3} moments={4} still={2}>
        <Actor at={[1, 1]} size={size} turnsAway={1}>
          <SampleDisc type="King" color="black" size={size} />
        </Actor>
        <Actor at={[1, 1]} size={size} turnsUp={1}>
          <SampleDisc type="King" color="red" glyph="俥" size={size} />
        </Actor>
        {steps.map(at => (
          <Dot key={at.join()} at={at} cell={cell} comes={2} />
        ))}
        <Actor
          at={[
            [3, 1],
            [3, 1],
            [3, 1],
            [3, 0],
          ]}
          size={size}
        >
          <SampleDisc type="Pawn" color={color} glyph="兵" size={size} />
        </Actor>
      </GridStage>
    );
  },
});

const takes: RuleCard = {
  line: '走得到就能吃，不分大小',
  spoken: '兵先吃掉旁邊的俥，再吃掉旁邊的馬；蓋著的棋不能吃',
  Picture: ({ width, height, isPlaying }) => {
    const cell = stripCell(width, height);
    const size = cell * 0.96;
    return (
      <GridStage {...{ cell, isPlaying }} columns={5} rows={3} moments={3} still={0}>
        <Actor at={[1, 0]} size={size}>
          <SampleDisc type="King" color="black" size={size} />
        </Actor>
        <Prey at={[2, 1]} goes={1} cell={cell} glyph="俥" color="red" />
        <Prey at={[3, 1]} goes={2} cell={cell} glyph="馬" color="black" />
        <Actor
          at={[
            [1, 1],
            [2, 1],
            [3, 1],
          ]}
          size={size}
        >
          <SampleDisc type="Pawn" color="green" glyph="兵" size={size} />
        </Actor>
      </GridStage>
    );
  },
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
  Picture: size => (
    <WinnerPicture {...size} winner={drawDisc(winner)} others={others.map(drawDisc)} />
  ),
});

/** Classic pieces from strongest to weakest, on two rows */
const RANKS = ['帥', '仕', '相', '俥', '傌', '炮', '兵'];
const FIRST_ROW = 4;
const Ranks: RuleCard['Picture'] = ({ width, height, isPlaying }) => {
  const step = width / FIRST_ROW;
  const size = Math.floor(step - 18);
  const spotOf = (i: number): Spot => [
    i < FIRST_ROW ? (i + 0.5) * step : (i - FIRST_ROW + 1) * step,
    height * (i < FIRST_ROW ? 0.28 : 0.72),
  ];
  return (
    <Stage {...{ width, height, isPlaying }} moments={RANKS.length} rest={60} still={0}>
      {RANKS.slice(1).map((glyph, i) => {
        const [x, y] = spotOf(i + 1);
        return (
          <Actor key={glyph} at={[x - step / 2, y]} size={16}>
            <Icon name="next" size={16} color={COLORS.textMuted} />
          </Actor>
        );
      })}
      {RANKS.map((glyph, i) => (
        <Actor key={glyph} at={spotOf(i)} size={size} grows={[i]}>
          <SampleDisc type="King" color="red" glyph={glyph} size={size} />
        </Actor>
      ))}
    </Stage>
  );
};

/** One goes and takes the other; the other way round it comes back */
const PawnAndKing: RuleCard['Picture'] = ({ width, height, isPlaying }) => {
  const size = Math.floor(height * 0.36);
  const [left, right] = [width / 2 - size * 1.25, width / 2 + size * 1.25];
  const [top, bottom] = [height * 0.25, height * 0.75];
  return (
    <Stage {...{ width, height, isPlaying }} moments={4} still={0}>
      <Actor at={[width / 2, top]} size={30} goes={1}>
        <Icon name="next" size={30} color={COLORS.textMuted} />
      </Actor>
      <Actor at={[right, top]} size={size} goes={1}>
        <SampleDisc type="King" color="black" glyph="將" size={size} />
      </Actor>
      <Actor
        at={[
          [left, top],
          [right, top],
        ]}
        size={size}
      >
        <SampleDisc type="Pawn" color="red" glyph="兵" size={size} />
      </Actor>
      <Actor at={[right, bottom]} size={size}>
        <SampleDisc type="Pawn" color="black" glyph="卒" size={size} />
      </Actor>
      <Actor
        at={[
          [left, bottom],
          [left, bottom],
          [width / 2 - size * 0.2, bottom],
          [left, bottom],
        ]}
        size={size}
      >
        <SampleDisc type="King" color="red" glyph="帥" size={size} />
      </Actor>
      <Actor at={[width / 2 + size * 0.55, bottom]} size={34}>
        <Icon name="close" size={34} color={COLORS.capture} />
      </Actor>
    </Stage>
  );
};

const Cannon: RuleCard['Picture'] = ({ height, isPlaying }) => (
  <MoveScene
    cell={Math.floor(height / 5)}
    isPlaying={isPlaying}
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
