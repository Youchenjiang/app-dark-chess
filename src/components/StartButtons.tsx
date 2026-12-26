/**
 * StartButtons - Start, or go on with an unfinished game; a new one asks before it takes its place
 */

import React, { useState } from 'react';
import { Button } from './Button';
import { RestartDialog } from './RestartDialog';

interface StartButtonsProps {
  isUnfinished: boolean;
  onStart: () => void;
  onContinue: () => void;
}

export const StartButtons: React.FC<StartButtonsProps> = ({
  isUnfinished,
  onStart,
  onContinue,
}) => {
  const [askRestart, setAskRestart] = useState(false);
  if (!isUnfinished) return <Button kind="primary" label="開始" onPress={onStart} />;
  return (
    <>
      <Button kind="primary" label="繼續" onPress={onContinue} />
      <Button label="新的一局" onPress={() => setAskRestart(true)} />
      {askRestart && <RestartDialog onConfirm={onStart} onCancel={() => setAskRestart(false)} />}
    </>
  );
};
