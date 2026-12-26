/**
 * KnockedOutDialog - Shown when no person is left while the computers could still play on
 */

import React from 'react';
import { Button } from './Button';
import { Dialog } from './Dialog';

interface KnockedOutDialogProps {
  title: string;
  onRematch: () => void;
  onWatch: () => void;
  onHome: () => void;
}

export const KnockedOutDialog: React.FC<KnockedOutDialogProps> = ({
  title,
  onRematch,
  onWatch,
  onHome,
}) => (
  <Dialog
    title={title}
    onClose={onWatch}
    footer={
      <>
        <Button kind="primary" label="再來一局" onPress={onRematch} />
        <Button label="看完這局" onPress={onWatch} />
        <Button label="選單" onPress={onHome} />
      </>
    }
  />
);
