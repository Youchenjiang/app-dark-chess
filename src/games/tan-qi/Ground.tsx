/**
 * Ground - What lies flat on the sand, seen from the same angle as the arena
 */

import React from 'react';
import { View, ViewStyle } from 'react-native';
import { TILT } from './layout';
import type { Spot } from './physics';

interface GroundProps {
  /** Its middle on the screen, and how far it reaches from there, in dp */
  at: Spot;
  reach: number;
  testID?: string;
  children: React.ReactNode;
}

/** Inside, one draws as if looking straight down */
export const Ground: React.FC<GroundProps> = ({ at: [x, y], reach, testID, children }) => (
  <View
    testID={testID}
    pointerEvents="none"
    style={{
      position: 'absolute',
      left: x - reach,
      top: y - reach,
      width: reach * 2,
      height: reach * 2,
      transform: [{ scaleY: TILT }],
    }}
  >
    {children}
  </View>
);

/** A circle in there, around its middle or that far from it */
export const circle = (reach: number, radius: number, [x, y]: Spot = [0, 0]): ViewStyle => ({
  position: 'absolute',
  left: reach + x - radius,
  top: reach + y - radius,
  width: radius * 2,
  height: radius * 2,
  borderRadius: radius,
});
