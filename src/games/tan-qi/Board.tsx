/**
 * Board - First everybody puts their pieces in place, then they shoot
 */

import React from 'react';
import type { BoardProps } from '../types';
import { Action, State, isLiningUp, isPreparing } from './engine';
import { LineUpBoard } from './LineUpBoard';
import { ShootingBoard } from './ShootingBoard';

export const Board: React.FC<BoardProps<State, Action>> = props => {
  const { state, suggestion } = props;
  if (isPreparing(state)) return <LineUpBoard {...props} />;
  const shot = suggestion && !isLiningUp(suggestion) ? suggestion : null;
  return <ShootingBoard {...props} recent={[]} suggestion={shot} />;
};
