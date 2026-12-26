/**
 * RulesDialog - How to play the chosen mode of dark chess
 */

import React from 'react';
import { DARK_CHESS_RULES } from '../ui/darkChessRules';
import { RuleCards } from './RuleCards';

interface RulesDialogProps {
  mode: { id: string; name: string };
  /** What is different in this game, shown above the cards */
  note?: string;
  /** Words on the button that closes it */
  closeLabel?: string;
  onClose: () => void;
}

export const RulesDialog: React.FC<RulesDialogProps> = ({ mode, ...rest }) => (
  <RuleCards title={mode.name} rules={DARK_CHESS_RULES[mode.id]} {...rest} />
);
