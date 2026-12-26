/**
 * useRoom - What a game with other phones needs on its screen: why it waits, the way out, and
 * what to do about somebody who is gone. Without other phones it only leads home.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { BackHandler } from 'react-native';
import { useOnlineStore } from '../store/onlineStore';
import { KeepAwake } from './KeepAwake';
import { LeaveDialog } from './LeaveDialog';

interface RoomOptions {
  isApart: boolean;
  isEnded: boolean;
  onHome: () => void;
}

interface Room {
  /** Why nobody can play right now, or null while they can */
  heldUp: string | null;
  /** Asks first when others would lose their game */
  goHome: () => void;
  /** Another game with the same people, unless nobody is there for it */
  again?: () => void;
  /** Asked for another game, which starts once the others want it too */
  isWaiting: boolean;
  /** To be drawn over the screen */
  dialog: React.ReactElement | null;
}

export function useRoom({ isApart, isEnded, onHome }: RoomOptions): Room {
  const { stage, isHost, isCut, isOver, seats, wantsAgain, again, leave, letComputerPlay } =
    useOnlineStore();
  const [askLeave, setAskLeave] = useState(false);
  const isInRoom = isApart && stage === 'playing';
  /** Somebody went away on purpose; whoever has lost the connection may still be back */
  const isLeft = isInRoom && (isOver || seats.includes('open'));

  const heldUp =
    !isInRoom || isEnded
      ? null
      : isLeft
        ? '對手離開了'
        : isCut
          ? '斷線了，正在連回'
          : seats.includes('away')
            ? '對手斷線，等對方回來'
            : null;

  const leaveRoom = useCallback(() => {
    leave();
    onHome();
  }, [leave, onHome]);
  const goHome = useCallback(() => {
    if (!isApart) onHome();
    else if (isEnded) leaveRoom();
    else setAskLeave(true);
  }, [isApart, isEnded, onHome, leaveRoom]);

  useEffect(() => {
    if (!isApart) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      goHome();
      return true;
    });
    return () => subscription.remove();
  }, [isApart, goHome]);

  // Only where the game runs can somebody take a place, so the others wait for that phone
  const isStuck = isLeft && (isOver || isHost);
  return {
    heldUp,
    goHome,
    again: isInRoom && !isOver ? again : undefined,
    isWaiting: wantsAgain,
    dialog: isApart ? (
      <>
        <KeepAwake />
        {!isEnded && (askLeave || isStuck) && (
          <LeaveDialog
            isOver={isStuck}
            onLeave={leaveRoom}
            onStay={() => setAskLeave(false)}
            onComputer={
              isInRoom && isHost && heldUp
                ? () => {
                    setAskLeave(false);
                    letComputerPlay();
                  }
                : undefined
            }
          />
        )}
      </>
    ) : null,
  };
}
