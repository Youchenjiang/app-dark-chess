/**
 * SizePicture - The whole board at the start of a game for three, small enough to choose from
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { COLORS, PIECE_PAINT } from '../../ui/theme';
import { getDrawing } from './drawing';
import { SIDE_COLORS } from './sides';
import { Size, getStar } from './star';

export const SizePicture: React.FC<{ board: Size; size: number }> = ({ board, size }) => {
  const star = getStar(board);
  const { width, height, places } = getDrawing(star);
  const unit = size / height;
  return (
    <View style={{ width: width * unit, height: size }}>
      {star.holes.map(({ index }) => {
        const owner = star.sides[3].findIndex(side => side.homeHoles.includes(index));
        const round = unit * (owner < 0 ? 0.4 : 0.92);
        return (
          <View
            key={index}
            style={[
              styles.hole,
              {
                width: round,
                height: round,
                borderRadius: round / 2,
                left: places[index].x * unit - round / 2,
                top: places[index].y * unit - round / 2,
              },
              owner >= 0 && { backgroundColor: PIECE_PAINT[SIDE_COLORS[3][owner]].face },
            ]}
          />
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  hole: { position: 'absolute', backgroundColor: COLORS.boardLine },
});
