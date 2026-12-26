/**
 * TableScreen - Who plays the next game of dark chess
 */

import React, { useState } from 'react';
import { MoreDialog } from '../components/MoreDialog';
import { SeatsLayout } from '../components/SeatsLayout';
import { StartButtons } from '../components/StartButtons';
import { isUnfinished, useGameStore } from '../store/gameStore';
import { canTeamUp, isComputer } from '../store/seats';

interface TableScreenProps {
  onHome: () => void;
  onPlay: () => void;
}

export const TableScreen: React.FC<TableScreenProps> = ({ onHome, onPlay }) => {
  const { others, setOther, teamsUp, cheats, match, newMatch } = useGameStore();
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
          others.some(isComputer)
            ? {
                text: extras.join('・') || '更多',
                spoken: ['更多', ...extras].join('，'),
                onPress: () => setShowMore(true),
              }
            : undefined
        }
      >
        <StartButtons
          isUnfinished={isUnfinished({ match })}
          onStart={() => {
            newMatch();
            onPlay();
          }}
          onContinue={onPlay}
        />
      </SeatsLayout>
      {showMore && <MoreDialog onClose={() => setShowMore(false)} />}
    </>
  );
};
