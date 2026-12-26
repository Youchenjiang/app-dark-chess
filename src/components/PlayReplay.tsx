/**
 * PlayReplay - Look back at a decided game that plugs in. Nothing is hidden any more.
 */

import React, { useState } from 'react';
import type { AnyGame } from '../games';
import { Play, findRecent } from '../store/play';
import { ownPlayer } from '../store/seats';
import { getPlayerNames } from '../ui/labels';
import { PlayDetail, cardsOf } from './PlayDetail';
import { Playback, PlaybackProps } from './Playback';
import { PlayerCards } from './PlayerCards';
import { StatusLine } from './StatusLine';

const ignore = () => {};

export const PlayReplay: React.FC<PlaybackProps & { game: AnyGame; play: Play }> = ({
  game,
  play,
  ...playback
}) => {
  const [shownPlayer, setShownPlayer] = useState<number | null>(null);
  const names = getPlayerNames(play.seats);
  const last = play.steps.length;
  /** The game as it was after so many steps */
  const at = (step: number): Play =>
    step < last
      ? { ...play, state: play.steps[step].before, steps: play.steps.slice(0, step) }
      : play;

  return (
    <Playback
      {...playback}
      last={last}
      msOf={step => {
        if (!game.showingOf || step === 0) return 0;
        const { before, player, action } = play.steps[step - 1];
        return game.showingOf(before, player, action, false).ms;
      }}
      renderTop={step => {
        const { state, steps } = at(step);
        const played = steps[step - 1];
        const note =
          played && game.describeAction(played.before, played.player, played.action).text;
        return (
          <>
            <PlayerCards
              players={cardsOf(game, state, names, game.engine.playersToAct(state), setShownPlayer)}
            />
            <StatusLine
              lead={`${step}／${last} 步`}
              text={played ? `${names[played.player]}${note}` : '開局'}
            />
            {shownPlayer !== null && (
              <PlayDetail
                game={game}
                state={state}
                player={shownPlayer}
                name={names[shownPlayer]}
                onClose={() => setShownPlayer(null)}
              />
            )}
          </>
        );
      }}
      renderBoard={(step, area) => (
        <game.Board
          {...area}
          state={at(step).state}
          player={null}
          viewer={ownPlayer(play.seats) ?? 0}
          recent={findRecent(game, at(step))}
          suggestion={null}
          onAction={ignore}
          onHint={ignore}
        />
      )}
    />
  );
};
