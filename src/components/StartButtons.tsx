/**
 * StartButtons - Start, or go on with an unfinished game; a new one asks before it takes its place.
 * Somebody who has just chosen other players wants a new game, so that button comes first then.
 */

import React, { useState } from 'react';
import { Button } from './Button';
import { RestartDialog } from './RestartDialog';

interface StartButtonsProps {
  isUnfinished: boolean;
  /** The choices on this page are not those of the unfinished game */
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
  const goOn = { label: '繼續', onPress: onContinue };
  const startNew = { label: '新的一局', onPress: () => setAskRestart(true) };
  const [first, second] = isChanged ? [startNew, goOn] : [goOn, startNew];
  return (
    <>
      <Button kind="primary" {...first} />
      <Button {...second} />
      {askRestart && <RestartDialog onConfirm={onStart} onCancel={() => setAskRestart(false)} />}
    </>
  );
};
