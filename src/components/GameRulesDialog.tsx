/**
 * GameRulesDialog - How to play one of the games that plug in; also shown before its first game
 */

import React from 'react';
import type { AnyGame } from '../games';
import { RuleCards } from './RuleCards';

interface GameRulesDialogProps {
  game: AnyGame;
  playerCount: number;
  /** Words on the button that closes it */
  closeLabel?: string;
  onClose: () => void;
}

export const GameRulesDialog: React.FC<GameRulesDialogProps> = ({ game, playerCount, ...rest }) => (
  <RuleCards title={game.name} rules={game.rules(playerCount)} {...rest} />
);
