/**
 * PlayerStrip - Each player's side and pieces left in dark chess; a tap shows what a side took
 * and lost
 */

import React from 'react';
import { getCaptureLeader } from '../core/GameEngine';
import { Match } from '../core/types';
import { countPieces, getPlayerFaction, isCountNear } from '../ui/labels';
import { PlayerCards } from './PlayerCards';

interface PlayerStripProps {
  match: Match;
  playerNames: string[];
  /** A side's card was pressed */
  onShow: (factionId: string) => void;
}

export const PlayerStrip: React.FC<PlayerStripProps> = ({ match, playerNames, onShow }) => {
  // Captures only matter once they are about to be counted
  const leaderId = match.status !== 'ended' && isCountNear(match) ? getCaptureLeader(match) : null;
  return (
    <PlayerCards
      players={playerNames.map((name, playerIndex) => {
        const isTurn = match.status !== 'ended' && match.currentPlayerIndex === playerIndex;
        const faction = getPlayerFaction(match, playerIndex);
        if (!faction) return { color: null, name, text: ' ', isTurn, isOut: false };
        const left = countPieces(match, faction.id);
        const leads = faction.id === leaderId;
        return {
          color: faction.color,
          name,
          text: `剩 ${left}`,
          spoken: `剩 ${left} 顆${leads ? '，領先' : ''}`,
          isTurn,
          isOut: !match.activeFactions.includes(faction.id),
          leads,
          hint: '看吃了哪些棋',
          onPress: () => onShow(faction.id),
        };
      })}
    />
  );
};
