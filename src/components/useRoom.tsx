/**
 * useRoom - What a game with other phones needs on its screen: why it waits, the way out, and
 * what to do about somebody who is gone. Without other phones it only leads home.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { BackHandler } from 'react-native';
import { useOnlineStore } from '../store/onlineStore';
import type { Player } from '../store/seats';
import { getPlayerNames } from '../ui/labels';
import { KeepAwake } from './KeepAwake';
import { LeaveDialog } from './LeaveDialog';

/** Long enough for a phone to find the way back by itself */
const PATIENCE_MS = 20_000;

interface RoomOptions {
  /** Everybody in the order they play */
  players: Player[];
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

export function useRoom({ players, isApart, isEnded, onHome }: RoomOptions): Room {
  const { stage, isHost, isCut, isOver, seats, wantsAgain, again, leave, letComputerPlay } =
    useOnlineStore();
  const [askLeave, setAskLeave] = useState(false);
  const isInRoom = isApart && stage === 'playing';
  const isAway = isInRoom && !isEnded && seats.includes('away');
  /** Lost for so long that the host is asked what to do */
  const [isLongAway, setIsLongAway] = useState(false);
  useEffect(() => {
    if (!isAway || !isHost || isLongAway) return;
    const timer = setTimeout(() => setIsLongAway(true), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [isAway, isHost, isLongAway]);
  useEffect(() => {
    if (!isAway) setIsLongAway(false);
  }, [isAway]);
  /** Somebody went away on purpose; whoever has lost the connection may still be back */
  const isLeft = isInRoom && (isOver || seats.includes('open'));

  // With two others, which of them; whoever goes on without the host has nobody left
  const names = getPlayerNames(players).filter((_, i) => seats[i] !== 'here');
  const missing = names.length === 1 && !isOver ? names[0] : '對手';
  const heldUp =
    !isInRoom || isEnded
      ? null
      : isLeft
        ? `${missing}離開了`
        : isCut
          ? '斷線了，正在連回'
          : seats.includes('away')
            ? `${missing}斷線，等對方回來`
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
        {!isEnded && (askLeave || isStuck || isLongAway) && (
          <LeaveDialog
            missing={missing}
            isOver={isStuck}
            isLost={isLongAway && !askLeave}
            onLeave={leaveRoom}
            onStay={() => {
              setAskLeave(false);
              setIsLongAway(false); // Asked again later
            }}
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
