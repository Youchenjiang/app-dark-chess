/**
 * PlayDetail - More about one player, from the game itself
 */

import React from 'react';
import type { AnyGame } from '../games';
import { factionName } from '../ui/labels';
import { Button } from './Button';
import { Dialog } from './Dialog';

interface PlayDetailProps {
  game: AnyGame;
  state: unknown;
  player: number;
  name: string;
  onClose: () => void;
}

export const PlayDetail: React.FC<PlayDetailProps> = ({ game, state, player, name, onClose }) => {
  const { PlayerDetail } = game;
  const { color } = game.describePlayer(state, player);
  if (!PlayerDetail) return null;
  return (
    <Dialog
      title={color ? factionName(color) : name}
      onClose={onClose}
      footer={<Button kind="primary" label="知道了" onPress={onClose} />}
    >
      <PlayerDetail state={state} player={player} />
    </Dialog>
  );
};

/** Everybody's card above the board */
export const cardsOf = (
  game: AnyGame,
  state: unknown,
  names: string[],
  acting: number[],
  onShow: (player: number) => void
) =>
  names.map((name, player) => ({
    ...game.describePlayer(state, player),
    name,
    isTurn: acting.includes(player),
    isOut: game.engine.isOut(state, player),
    hint: '看更多',
    onPress: game.PlayerDetail && (() => onShow(player)),
  }));
