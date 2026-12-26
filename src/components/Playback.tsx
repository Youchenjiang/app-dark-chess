/**
 * Playback - Step through a decided game, or let it play by itself
 */

import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { gameStyles, useBoardArea } from '../ui/gameLayout';
import { IconButton, IconName } from './IconButton';

const PLAYBACK_MS = 800;

export interface PlaybackProps {
  /** Position to begin at, 0 being the start of the game */
  firstStep: number;
  /** Start playing at once */
  autoPlays?: boolean;
  /** Ways out, on the left */
  buttons: { icon: IconName; label: string; onPress: () => void }[];
}

interface Props extends PlaybackProps {
  /** The last position */
  last: number;
  /** For boards that take a while to show how a position came about */
  msOf?: (step: number) => number;
  /** Cards and status line above the board */
  renderTop: (step: number) => React.ReactNode;
  renderBoard: (step: number, area: { width: number; height: number }) => React.ReactNode;
}

export const Playback: React.FC<Props> = ({
  last,
  msOf,
  firstStep,
  autoPlays = false,
  buttons,
  renderTop,
  renderBoard,
}) => {
  const [step, setStep] = useState(firstStep);
  const [isPlaying, setIsPlaying] = useState(autoPlays);
  const { area, onLayout } = useBoardArea();

  // One step at a time, up to the last position
  useEffect(() => {
    if (!isPlaying) return;
    if (step >= last) {
      setIsPlaying(false);
      return;
    }
    const timer = setTimeout(() => setStep(step + 1), PLAYBACK_MS + (msOf?.(step) ?? 0));
    return () => clearTimeout(timer);
    // How long a step takes never changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, step, last]);

  const stepTo = (next: number) => {
    setIsPlaying(false);
    setStep(next);
  };
  const togglePlaying = () => {
    if (!isPlaying && step === last) setStep(0);
    setIsPlaying(!isPlaying);
  };

  return (
    <View style={gameStyles.screen}>
      <View style={gameStyles.header}>
        {buttons.map(button => (
          <IconButton key={button.icon} {...button} />
        ))}
        <View style={gameStyles.spacer} />
        <IconButton icon="first" label="從頭" disabled={step === 0} onPress={() => stepTo(0)} />
        <IconButton
          icon="previous"
          label="上一步"
          disabled={step === 0}
          onPress={() => stepTo(step - 1)}
        />
        <IconButton
          icon={isPlaying ? 'pause' : 'play'}
          label={isPlaying ? '暫停' : '播放'}
          onPress={togglePlaying}
        />
        <IconButton
          icon="next"
          label="下一步"
          disabled={step === last}
          onPress={() => stepTo(step + 1)}
        />
      </View>

      {renderTop(step)}

      <View testID="board-area" style={gameStyles.boardArea} onLayout={onLayout}>
        {renderBoard(step, area)}
      </View>
    </View>
  );
};
