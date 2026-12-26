/**
 * LeaveDialog - Before leaving a game with other phones, and after the others have left it
 */

import React from 'react';
import { Button } from './Button';
import { Dialog } from './Dialog';

interface LeaveDialogProps {
  /** The others are gone, so there is nothing to stay for */
  isOver: boolean;
  onLeave: () => void;
  onStay: () => void;
  /** Go on against the computer; left out where that is not possible */
  onComputer?: () => void;
}

export const LeaveDialog: React.FC<LeaveDialogProps> = ({
  isOver,
  onLeave,
  onStay,
  onComputer,
}) => (
  <Dialog
    title={isOver ? '對手離開了' : '離開對局？'}
    onClose={isOver ? onLeave : onStay}
    footer={
      <>
        {!isOver && <Button kind="primary" label="留下" onPress={onStay} />}
        {onComputer && (
          <Button kind={isOver ? 'primary' : 'quiet'} label="讓電腦接手" onPress={onComputer} />
        )}
        <Button label={isOver ? '選單' : '離開'} onPress={onLeave} />
      </>
    }
  />
);
