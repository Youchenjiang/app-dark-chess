/** Emblem - Three stones, each over a corner of the one before */

import React from 'react';
import { View } from 'react-native';
import { EMBLEM_INSIDE, EmblemBoard } from '../../components/EmblemBoard';
import { SIDE_COLORS } from './sides';
import { Stone } from './Stone';

const SPOTS = [
  { left: 0.24, top: 0.02 },
  { left: 0, top: 0.44 },
  { left: 0.48, top: 0.44 },
];

export const Emblem: React.FC<{ size: number }> = ({ size: outside }) => {
  const size = outside * EMBLEM_INSIDE * 0.86;
  return (
    <EmblemBoard size={outside}>
      <View style={{ width: size, height: size }}>
        {SIDE_COLORS.map((color, i) => (
          <View
            key={color}
            style={{ position: 'absolute', left: SPOTS[i].left * size, top: SPOTS[i].top * size }}
          >
            <Stone color={color} size={size * 0.52} />
          </View>
        ))}
      </View>
    </EmblemBoard>
  );
};
