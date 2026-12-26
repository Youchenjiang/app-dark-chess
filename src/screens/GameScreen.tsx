/**
 * GameScreen - Players, turn, board and captured pieces, sized to fit one phone screen
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Vibration, View, useWindowDimensions } from 'react-native';
import { Pace, findUndoIndex, isPersonOut, useGameStore } from '../store/gameStore';
import { Piece } from '../core/types';
import { landingTime } from '../components/BoardPiece';
import { BoardView } from '../components/BoardView';
import { Button } from '../components/Button';
import { CapturedTray } from '../components/CapturedTray';
import { IntroDialog } from '../components/IntroDialog';
import { KnockedOutDialog } from '../components/KnockedOutDialog';
import { PlayerStrip } from '../components/PlayerStrip';
import { ReviewBar } from '../components/ReviewBar';
import { ResultDialog } from '../components/ResultDialog';
import { RestartDialog } from '../components/RestartDialog';
import { RulesDialog } from '../components/RulesDialog';
import { Toast } from '../components/Toast';
import { TurnBanner } from '../components/TurnBanner';
import {
  describeCheat,
  describeEvent,
  describeOthersActions,
  describeSelection,
  describeSuggestion,
  describeThinking,
  errorMessage,
  factionName,
  getPlayerNames,
} from '../ui/labels';
import { playSound } from '../ui/sounds';
import { MAX_CONTENT_WIDTH } from '../ui/theme';

const SIDE_PADDING = 10;
/** Long enough to follow the last move before the computer answers */
const COMPUTER_PAUSE_MS: Record<Pace, number> = { slow: 1300, normal: 700, fast: 400 };
/** After the last piece has landed */
const WIN_SOUND_DELAY_MS = 550;
/** The winning pieces bounce before the result covers the board */
const RESULT_DELAY_MS = 1500;
/** Pace of a finished game played back by itself */
const PLAYBACK_MS = 800;
const UNDO_OFF_AFTER_FLIP = '翻開的棋子大家都看到了，不能悔棋';
/** Everything except the board; only used until the real space has been measured */
const ESTIMATED_CHROME = 240;

export const GameScreen: React.FC<{ onHome: () => void }> = ({ onHome }) => {
  const {
    sounds,
    vibrates,
    pace,
    introducedModeIds,
    gameId,
    match,
    seats,
    matchTeamsUp,
    matchCheat,
    history,
    suggestion,
    error,
  } = useGameStore();
  const { markIntroduced, rematch, playComputerTurn, undo, suggest, clearError } = useGameStore();
  const window = useWindowDimensions();
  const [boardArea, setBoardArea] = useState<{ width: number; height: number } | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [askRestart, setAskRestart] = useState(false);
  const [selectedPiece, setSelectedPiece] = useState<Piece | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [watchedGameId, setWatchedGameId] = useState<number | null>(null);
  const [showResult, setShowResult] = useState(false);
  /** Position shown while looking back at a finished game; null while its result is up */
  const [reviewStep, setReviewStep] = useState<number | null>(null);
  const [isPlayingBack, setIsPlayingBack] = useState(false);

  const isEnded = match?.status === 'ended';
  const isComputerTurn = !!match && !isEnded && seats[match.currentPlayerIndex] === 'computer';
  const isOut = isPersonOut({ match, seats });
  /** Knocked out, and not yet asked whether to watch the rest */
  const isAskingToWatch = isOut && !isEnded && watchedGameId !== gameId;

  /** The computers wait too, when one of them starts */
  const isIntroUp = !!match && !match.turnCount && !introducedModeIds.includes(match.mode.id);

  // Give each computer move time to be seen; hurry once nobody is waiting to play
  useEffect(() => {
    if (!isComputerTurn || isAskingToWatch || isIntroUp) return;
    const timer = setTimeout(playComputerTurn, isOut ? 300 : COMPUTER_PAUSE_MS[pace]);
    return () => clearTimeout(timer);
  }, [match, isComputerTurn, isAskingToWatch, isIntroUp, isOut, pace, playComputerTurn]);

  // React to an action that was just played, not to one brought back by undo or continue
  const seenTurn = useRef(match?.turnCount ?? 0);
  useEffect(() => {
    const turn = match?.turnCount ?? 0;
    const isNew = turn === seenTurn.current + 1;
    seenTurn.current = turn;
    if (!match || !isNew) {
      setNotice(null);
      return;
    }

    // Say who got which side, or who is out
    const event = describeEvent(match, history[history.length - 1], seats);
    if (event) setNotice(event);

    // A short buzz when a piece is taken, a longer one when the game is over
    if (!vibrates) return;
    if (match.status === 'ended') Vibration.vibrate(120);
    else if (match.lastAction?.captured) Vibration.vibrate(25);
  }, [match, history, seats, vibrates]);

  // Heard as the piece lands. A win against computers is only the person's own.
  const heardTurn = useRef(match?.turnCount ?? 0);
  useEffect(() => {
    const turn = match?.turnCount ?? 0;
    const isNew = turn === heardTurn.current + 1;
    heardTurn.current = turn;
    if (!isNew || !sounds || !match?.lastAction) return;
    const { type } = match.lastAction;
    const timers = [
      setTimeout(
        () => playSound(type),
        landingTime(match.lastAction, match.mode.gridDimensions.cols)
      ),
    ];
    const isWon =
      match.winner !== null &&
      (!seats.includes('computer') || match.winner === match.playerFactionMap[0]);
    if (isWon) timers.push(setTimeout(() => playSound('win'), WIN_SOUND_DELAY_MS));
    return () => timers.forEach(clearTimeout);
  }, [match, seats, sounds]);

  const dismissNotice = useCallback(() => setNotice(null), []);

  // Let the last move be seen before the result covers the board
  useEffect(() => {
    setReviewStep(null);
    setIsPlayingBack(false);
    setShowResult(false);
    if (!isEnded) return;
    const timer = setTimeout(() => setShowResult(true), RESULT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [isEnded, gameId]);

  // Play a finished game back one step at a time, up to its last position
  useEffect(() => {
    if (!isPlayingBack || reviewStep === null) return;
    if (reviewStep >= history.length) {
      setIsPlayingBack(false);
      return;
    }
    const timer = setTimeout(() => setReviewStep(reviewStep + 1), PLAYBACK_MS);
    return () => clearTimeout(timer);
  }, [isPlayingBack, reviewStep, history.length]);

  if (!match) {
    return null;
  }

  const contentWidth = Math.min(window.width, MAX_CONTENT_WIDTH) - SIDE_PADDING * 2;
  const area = boardArea ?? { width: contentWidth, height: window.height - ESTIMATED_CHROME };
  const playerNames = getPlayerNames(seats);
  const canUndo = !isEnded && findUndoIndex({ history, match, seats }) >= 0;
  // Nothing else blocks undo while the person is still in and has played
  const hasPlayed = history.some(state => seats[state.currentPlayerIndex] === 'human');
  const isUndoOffAfterFlip = !canUndo && !isEnded && !isOut && hasPlayed;

  const isReviewing = isEnded && reviewStep !== null;
  const shown = isReviewing ? (history[reviewStep] ?? match) : match;

  const sayNotOwn = () =>
    setNotice(
      match.playerFactionMap[match.currentPlayerIndex]
        ? '這是對手的棋，不能走'
        : '先翻一顆棋子，才知道哪些是你的'
    );

  const stepTo = (step: number) => {
    setIsPlayingBack(false);
    setReviewStep(step);
  };
  const togglePlayback = () => {
    if (!isPlayingBack && reviewStep === history.length) setReviewStep(0);
    setIsPlayingBack(!isPlayingBack);
  };

  const hint = isOut
    ? '你出局了，看電腦下完這一局'
    : isComputerTurn
      ? describeThinking(matchTeamsUp && match.activeFactions.length > 2, matchCheat)
      : suggestion
        ? describeSuggestion(match, suggestion)
        : selectedPiece
          ? describeSelection(match, selectedPiece)
          : (match.turnCount ?? 0) > match.mode.playerCount
            ? (describeOthersActions(match, history, playerNames) ?? undefined)
            : undefined;

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Button compact label="選單" onPress={onHome} />
        <View style={styles.spacer} />
        {isReviewing ? (
          <>
            <Button compact label="從頭" disabled={reviewStep === 0} onPress={() => stepTo(0)} />
            <Button compact label={isPlayingBack ? '暫停' : '播放'} onPress={togglePlayback} />
          </>
        ) : (
          <>
            <Button
              compact
              label="悔棋"
              disabled={!canUndo}
              onPress={undo}
              onDisabledPress={
                isUndoOffAfterFlip ? () => setNotice(UNDO_OFF_AFTER_FLIP) : undefined
              }
            />
            <Button compact label="提示" disabled={isEnded || isComputerTurn} onPress={suggest} />
          </>
        )}
        <Button compact label="玩法" onPress={() => setShowRules(true)} />
        <Button
          compact
          label={isEnded ? '再玩' : '重來'}
          onPress={isEnded || isOut || !match.turnCount ? rematch : () => setAskRestart(true)}
        />
      </View>

      <PlayerStrip match={shown} playerNames={playerNames} />
      {isReviewing ? (
        <ReviewBar
          match={shown}
          playerNames={playerNames}
          step={reviewStep}
          stepCount={history.length}
          onStep={stepTo}
        />
      ) : (
        <TurnBanner match={match} playerNames={playerNames} hint={isEnded ? undefined : hint} />
      )}

      <View
        testID="board-area"
        style={styles.boardArea}
        onLayout={({ nativeEvent: { layout } }) =>
          setBoardArea({ width: layout.width, height: layout.height })
        }
      >
        <BoardView
          // A fresh board per game: otherwise pieces would slide to their new places face up
          key={gameId}
          width={area.width}
          height={area.height}
          reviewStep={isReviewing ? reviewStep : undefined}
          onSelect={setSelectedPiece}
          onNotOwn={sayNotOwn}
          locked={isComputerTurn}
        />
      </View>

      <CapturedTray match={shown} width={contentWidth} />

      {notice && !error && !isAskingToWatch && !isEnded && (
        <Toast message={notice} onDismiss={dismissNotice} />
      )}
      {error && <Toast message={errorMessage(error)} onDismiss={clearError} />}
      {isAskingToWatch && (
        <KnockedOutDialog
          onRematch={rematch}
          onWatch={() => setWatchedGameId(gameId)}
          onHome={onHome}
        />
      )}
      {isIntroUp && (
        <IntroDialog
          modeId={match.mode.id}
          ownSide={matchCheat?.color ? factionName(matchCheat.color) : undefined}
          onStart={() => markIntroduced(match.mode.id)}
          onRules={() => {
            markIntroduced(match.mode.id);
            setShowRules(true);
          }}
        />
      )}
      {askRestart && (
        <RestartDialog
          onConfirm={() => {
            setAskRestart(false);
            rematch();
          }}
          onCancel={() => setAskRestart(false)}
        />
      )}
      {showRules && (
        <RulesDialog
          modeId={match.mode.id}
          note={matchCheat ? `這一局是作弊模式：${describeCheat(matchCheat)}。` : undefined}
          onClose={() => setShowRules(false)}
        />
      )}
      {isEnded && showResult && !isReviewing && (
        <ResultDialog
          match={match}
          playerNames={playerNames}
          isCheat={matchCheat !== null}
          onRematch={rematch}
          onHome={onHome}
          onViewBoard={() => setReviewStep(history.length)}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    alignSelf: 'center',
    paddingHorizontal: SIDE_PADDING,
    paddingVertical: 8,
    gap: 7,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  spacer: { flex: 1 },
  boardArea: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
