/**
 * Replay - Look back at a decided game, step by step or played back
 */

import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { ReplayGame } from '../store/pastGames';
import { gameStyles, useBoardArea } from '../ui/gameLayout';
import { describeLastAction, getPlayerNames } from '../ui/labels';
import { BoardView } from './BoardView';
import { IconButton, IconName } from './IconButton';
import { PlayerStrip } from './PlayerStrip';
import { SidePiecesDialog } from './SidePiecesDialog';
import { StatusLine } from './StatusLine';

const PLAYBACK_MS = 800;

interface ReplayProps {
  game: ReplayGame;
  /** Position to begin at, 0 being the start of the game */
  firstStep: number;
  /** Start playing at once */
  autoPlays?: boolean;
  /** Ways out, on the left */
  buttons: { icon: IconName; label: string; onPress: () => void }[];
}

export const Replay: React.FC<ReplayProps> = ({ game, firstStep, autoPlays = false, buttons }) => {
  const { match, history, seats } = game;
  const [step, setStep] = useState(firstStep);
  const [isPlaying, setIsPlaying] = useState(autoPlays);
  const [shownSideId, setShownSideId] = useState<string | null>(null);
  const { area, onLayout } = useBoardArea();
  const playerNames = getPlayerNames(seats);
  const last = history.length;
  const shown = history[step] ?? match;

  // One step at a time, up to the last position
  useEffect(() => {
    if (!isPlaying) return;
    if (step >= last) {
      setIsPlaying(false);
      return;
    }
    const timer = setTimeout(() => setStep(step + 1), PLAYBACK_MS);
    return () => clearTimeout(timer);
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

      <PlayerStrip match={shown} playerNames={playerNames} onShow={setShownSideId} />
      <StatusLine lead={`${step}／${last} 步`} text={describeLastAction(shown, playerNames)} />

      <View testID="board-area" style={gameStyles.boardArea} onLayout={onLayout}>
        <BoardView
          width={area.width}
          height={area.height}
          replay={{ ...game, match: shown, history: history.slice(0, step) }}
        />
      </View>

      {shownSideId && (
        <SidePiecesDialog
          match={shown}
          factionId={shownSideId}
          onClose={() => setShownSideId(null)}
        />
      )}
    </View>
  );
};
