/**
 * GameRulesDialog - How to play one of the games that plug in; also shown before its first game
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { AnyGame } from '../games';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { IconLegend } from './IconLegend';

interface GameRulesDialogProps {
  game: AnyGame;
  playerCount: number;
  /** Say what the pictures above the board are */
  showsIcons?: boolean;
  /** Words on the button that closes it */
  closeLabel?: string;
  onClose: () => void;
}

export const GameRulesDialog: React.FC<GameRulesDialogProps> = ({
  game,
  playerCount,
  showsIcons = false,
  closeLabel = '知道了',
  onClose,
}) => (
  <Dialog
    title={game.name}
    onClose={onClose}
    footer={<Button kind="primary" label={closeLabel} onPress={onClose} />}
  >
    <View style={styles.rules}>
      <game.Rules playerCount={playerCount} />
      {showsIcons && <IconLegend />}
    </View>
  </Dialog>
);

const styles = StyleSheet.create({ rules: { gap: 14 } });
