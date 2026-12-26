/**
 * Replay - Look back at a decided game of dark chess
 */

import React, { useState } from 'react';
import type { ReplayGame } from '../store/pastGames';
import { describeLastAction, getPlayerNames } from '../ui/labels';
import { BoardView } from './BoardView';
import { Playback, PlaybackProps } from './Playback';
import { PlayerStrip } from './PlayerStrip';
import { SidePiecesDialog } from './SidePiecesDialog';
import { StatusLine } from './StatusLine';

export const Replay: React.FC<PlaybackProps & { game: ReplayGame }> = ({ game, ...playback }) => {
  const { match, history, seats } = game;
  const [shownSideId, setShownSideId] = useState<string | null>(null);
  const playerNames = getPlayerNames(seats);
  const last = history.length;

  return (
    <Playback
      {...playback}
      last={last}
      renderTop={step => {
        const shown = history[step] ?? match;
        return (
          <>
            <PlayerStrip match={shown} playerNames={playerNames} onShow={setShownSideId} />
            <StatusLine
              lead={`${step}／${last} 步`}
              text={describeLastAction(shown, playerNames)}
            />
            {shownSideId && (
              <SidePiecesDialog
                match={shown}
                factionId={shownSideId}
                onClose={() => setShownSideId(null)}
              />
            )}
          </>
        );
      }}
      renderBoard={(step, area) => (
        <BoardView
          {...area}
          replay={{ ...game, match: history[step] ?? match, history: history.slice(0, step) }}
        />
      )}
    />
  );
};
