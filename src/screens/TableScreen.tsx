/**
 * TableScreen - Who plays the next game of dark chess
 */

import React, { useState } from 'react';
import { Button } from '../components/Button';
import { MoreDialog } from '../components/MoreDialog';
import { SeatsLayout } from '../components/SeatsLayout';
import { StartButtons } from '../components/StartButtons';
import { hasNewChoices, isUnfinished, useGameStore } from '../store/gameStore';
import { canTeamUp, isComputer, needsRoom } from '../store/seats';

interface TableScreenProps {
  onHome: () => void;
  onPlay: () => void;
  /** Wait for somebody on another phone first */
  onWait: () => void;
}

export const TableScreen: React.FC<TableScreenProps> = ({ onHome, onPlay, onWait }) => {
  const game = useGameStore();
  const { others, setOther, teamsUp, cheats, match, newMatch } = game;
  const [showMore, setShowMore] = useState(false);
  // What is on takes the place of the word, so nobody plays with it unknowingly
  const extras = [teamsUp && canTeamUp(others) && '聯手', cheats && '作弊'].filter(Boolean);

  return (
    <>
      <SeatsLayout
        title="暗棋"
        others={others}
        canBeEmpty
        onChange={setOther}
        onHome={onHome}
        corner={
          others.some(isComputer) && !needsRoom(others)
            ? {
                text: extras.join('・') || '更多',
                spoken: ['更多', ...extras].join('，'),
                onPress: () => setShowMore(true),
              }
            : undefined
        }
      >
        {needsRoom(others) ? (
          // A game with another phone leaves the unfinished one alone
          <Button kind="primary" label="開始" onPress={onWait} />
        ) : (
          <StartButtons
            isUnfinished={isUnfinished({ match })}
            isChanged={hasNewChoices(game)}
            onStart={() => {
              newMatch();
              onPlay();
            }}
            onContinue={onPlay}
          />
        )}
      </SeatsLayout>
      {showMore && <MoreDialog onClose={() => setShowMore(false)} />}
    </>
  );
};
