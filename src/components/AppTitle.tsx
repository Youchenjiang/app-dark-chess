/**
 * AppTitle - The app's name as a drawn title. The tower of three pieces stands for 三.
 */

import React from 'react';
import { Image, useWindowDimensions } from 'react-native';
import { SHORT_SCREEN } from '../ui/theme';

/** Size it is drawn at */
const WIDTH = 280;
const HEIGHT = 93;

export const AppTitle: React.FC = () => {
  const screen = useWindowDimensions();
  const width = Math.min(screen.height < SHORT_SCREEN ? 200 : WIDTH, screen.width * 0.78);
  return (
    <Image
      source={require('../../assets/title/title-zh.png')}
      accessible
      accessibilityRole="header"
      accessibilityLabel="三人成棋"
      resizeMode="contain"
      fadeDuration={0}
      style={{ width, height: (width * HEIGHT) / WIDTH, alignSelf: 'center' }}
    />
  );
};
