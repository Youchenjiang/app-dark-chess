/**
 * StartButtons - Start, or go on with an unfinished game; a new one asks before it takes its place.
 * Going on keeps the players of that game, so once others are chosen a new game comes first.
 */

import React, { useState } from 'react';
import { Button } from './Button';
import { RestartDialog } from './RestartDialog';

interface StartButtonsProps {
  isUnfinished: boolean;
  /** Other players were chosen than those of the unfinished game */
  isChanged: boolean;
  onStart: () => void;
  onContinue: () => void;
}

export const StartButtons: React.FC<StartButtonsProps> = ({
  isUnfinished,
  isChanged,
  onStart,
  onContinue,
}) => {
  const [askRestart, setAskRestart] = useState(false);
  if (!isUnfinished) return <Button kind="primary" label="開始" onPress={onStart} />;
  const kindOf = (isFirst: boolean) => (isFirst ? 'primary' : undefined);
  const goOn = <Button key="go-on" kind={kindOf(!isChanged)} label="繼續" onPress={onContinue} />;
  const newGame = (
    <Button
      key="new"
      kind={kindOf(isChanged)}
      label="新的一局"
      onPress={() => setAskRestart(true)}
    />
  );
  return (
    <>
      {isChanged ? [newGame, goOn] : [goOn, newGame]}
      {askRestart && <RestartDialog onConfirm={onStart} onCancel={() => setAskRestart(false)} />}
    </>
  );
};
