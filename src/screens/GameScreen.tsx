/**
 * GameScreen - Players, turn and board, sized to fit one phone screen
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Vibration, View } from 'react-native';
import { Pace, areAllOut, findUndoIndex, useGameStore } from '../store/gameStore';
import { isPaused, useOnlineStore } from '../store/onlineStore';
import { isComputer, playsHere } from '../store/seats';
import { Piece } from '../core/types';
import { landingTime } from '../components/BoardPiece';
import { BoardView } from '../components/BoardView';
import { Countdown } from '../components/Countdown';
import { IconButton } from '../components/IconButton';
import { IntroDialog } from '../components/IntroDialog';
import { KeepAwake } from '../components/KeepAwake';
import { KnockedOutDialog } from '../components/KnockedOutDialog';
import { LeaveDialog } from '../components/LeaveDialog';
import { PlayerStrip } from '../components/PlayerStrip';
import { Replay } from '../components/Replay';
import { ResultDialog } from '../components/ResultDialog';
import { RestartDialog } from '../components/RestartDialog';
import { RulesDialog } from '../components/RulesDialog';
import { SidePiecesDialog } from '../components/SidePiecesDialog';
import { StatusLine } from '../components/StatusLine';
import { Toast } from '../components/Toast';
import {
  END_REASONS,
  describeCheat,
  describeOnlyChoice,
  describeEvent,
  describeLastAction,
  describeOthersActions,
  describeSelection,
  describeSuggestion,
  errorMessage,
  factionName,
  getPlayerFaction,
  getPlayerNames,
  isCountNear,
} from '../ui/labels';
import { playSound } from '../ui/sounds';
import { gameStyles, useBoardArea } from '../ui/gameLayout';

/** Long enough to follow the last move before the computer answers */
const COMPUTER_PAUSE_MS: Record<Pace, number> = { slow: 1300, normal: 700, fast: 400 };
/** After the last piece has landed */
const WIN_SOUND_DELAY_MS = 550;
/** The winning pieces bounce before the result covers the board */
const RESULT_DELAY_MS = 1500;
const UNDO_OFF_AFTER_FLIP = '翻棋不能悔棋';

export const GameScreen: React.FC<{ onHome: () => void }> = ({ onHome }) => {
  const {
    sounds,
    vibrates,
    pace,
    introducedModeIds,
    gameId,
    match,
    seats,
    matchCheat,
    history,
    suggestion,
    error,
    isApart,
    isAsking,
  } = useGameStore();
  const online = useOnlineStore();
  const { markIntroduced, rematch, playComputerTurn, undo, suggest, clearError } = useGameStore();
  const { area, onLayout } = useBoardArea();
  const [showRules, setShowRules] = useState(false);
  /** Side whose pieces are listed */
  const [shownSideId, setShownSideId] = useState<string | null>(null);
  const [askRestart, setAskRestart] = useState(false);
  const [askLeave, setAskLeave] = useState(false);
  const [selectedPiece, setSelectedPiece] = useState<Piece | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [watchedGameId, setWatchedGameId] = useState<number | null>(null);
  const [showResult, setShowResult] = useState(false);
  /** Looking back at the finished game, instead of at its result */
  const [isReviewing, setIsReviewing] = useState(false);

  const isEnded = match?.status === 'ended';
  const isComputerTurn = !!match && !isEnded && isComputer(seats[match.currentPlayerIndex]);
  const isOthersTurn = !!match && !isEnded && !playsHere(seats[match.currentPlayerIndex]);
  const isInRoom = isApart && online.stage === 'playing';
  const isHeldUp = isInRoom && !isEnded && (isPaused(online) || online.isOver);
  const isOut = areAllOut({ match, seats });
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

  const leaveRoom = useCallback(() => {
    online.leave();
    onHome();
  }, [online, onHome]);

  // A game with others ends for them too when this phone leaves, so that is asked first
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

  // Heard as the piece lands. Only a win on this phone is a reason to cheer.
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
      seats.some(
        (seat, player) => playsHere(seat) && match.playerFactionMap[player] === match.winner
      );
    if (isWon) timers.push(setTimeout(() => playSound('win'), WIN_SOUND_DELAY_MS));
    return () => timers.forEach(clearTimeout);
  }, [match, seats, sounds]);

  const dismissNotice = useCallback(() => setNotice(null), []);

  // Let the last move be seen before the result covers the board
  useEffect(() => {
    setIsReviewing(false);
    setShowResult(false);
    if (!isEnded) return;
    const timer = setTimeout(() => setShowResult(true), RESULT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [isEnded, gameId]);

  if (!match) {
    return null;
  }

  const playerNames = getPlayerNames(seats);
  const outTitle = playerNames[0] === '你' ? '你出局了' : '玩家都出局了';
  const canUndo = !isEnded && findUndoIndex({ history, match, seats }) >= 0;
  // Nothing else blocks undo while the person is still in and has played
  const hasPlayed = history.some(state => !isComputer(seats[state.currentPlayerIndex]));
  const isUndoOffAfterFlip = !canUndo && !isEnded && !isOut && hasPlayed;

  const sayNotOwn = () =>
    setNotice(match.playerFactionMap[match.currentPlayerIndex] ? '這是對手的棋' : '先翻一顆棋');

  const others =
    (match.turnCount ?? 0) > match.mode.playerCount
      ? describeOthersActions(match, history, playerNames)
      : null;
  const selection = selectedPiece && describeSelection(match, selectedPiece);
  const hint = isEnded
    ? '結束'
    : isOut
      ? outTitle
      : isHeldUp
        ? online.isOver
          ? '對手離開了'
          : online.isCut
            ? '斷線了，正在連回'
            : '對手斷線，等對方回來'
        : isOthersTurn
          ? isComputerTurn
            ? '電腦在想…'
            : '對手在想…'
          : suggestion
            ? describeSuggestion(match, suggestion)
            : (selection ?? others ?? describeOnlyChoice(match) ?? '');

  const turnName = playerNames[match.currentPlayerIndex];
  const turnFaction = getPlayerFaction(match, match.currentPlayerIndex);
  // In words too wherever there is room; two other players' actions fill the line
  const isWaiting = !isEnded && !isOut && !isOthersTurn && !isHeldUp && !suggestion && !selection;
  const hasRoomForTurn = isWaiting && !others?.includes('　');
  const spoken = [
    match.lastAction && describeLastAction(match, playerNames),
    !isEnded && `輪到${turnName}${turnFaction ? `（${factionName(turnFaction.color)}）` : ''}`,
    hint,
  ]
    .filter(Boolean)
    .join('。');

  if (isEnded && isReviewing) {
    return (
      <Replay
        game={{ match, history, seats, matchCheat }}
        firstStep={history.length}
        buttons={[
          { icon: 'home', label: '選單', onPress: goHome },
          ...(isApart ? [] : [{ icon: 'restart' as const, label: '再玩', onPress: rematch }]),
        ]}
      />
    );
  }

  return (
    <View style={gameStyles.screen}>
      <View style={gameStyles.header}>
        <IconButton icon="home" label="選單" onPress={goHome} onName={setNotice} />
        {!isApart && (
          <IconButton
            icon="restart"
            label={isEnded ? '再玩' : '重來'}
            onPress={isEnded || isOut || !match.turnCount ? rematch : () => setAskRestart(true)}
            onName={setNotice}
          />
        )}
        {match.movesWithoutCapture !== null && !isEnded ? (
          <Countdown
            left={match.movesWithoutCapture}
            isNear={isCountNear(match)}
            onPress={() => setNotice(END_REASONS['most-captures'])}
          />
        ) : (
          <View style={gameStyles.spacer} />
        )}
        {!isApart && (
          <>
            <IconButton
              icon="undo"
              label="悔棋"
              disabled={!canUndo}
              onPress={undo}
              onDisabledPress={
                isUndoOffAfterFlip ? () => setNotice(UNDO_OFF_AFTER_FLIP) : undefined
              }
              onName={setNotice}
            />
            <IconButton
              icon="bulb"
              label="提示"
              disabled={isEnded || isComputerTurn}
              onPress={suggest}
              onName={setNotice}
            />
          </>
        )}
        <IconButton
          icon="help"
          label="玩法"
          onPress={() => setShowRules(true)}
          onName={setNotice}
        />
      </View>

      <PlayerStrip match={match} playerNames={playerNames} onShow={setShownSideId} />
      <StatusLine
        lead={hasRoomForTurn ? `輪到${turnName}` : undefined}
        text={hint}
        spoken={spoken}
      />

      <View testID="board-area" style={gameStyles.boardArea} onLayout={onLayout}>
        <BoardView
          // A fresh board per game: otherwise pieces would slide to their new places face up
          key={gameId}
          width={area.width}
          height={area.height}
          onSelect={setSelectedPiece}
          onNotOwn={sayNotOwn}
          locked={isOthersTurn || isHeldUp || isAsking}
        />
      </View>

      {notice && !error && !isAskingToWatch && !isEnded && (
        <Toast message={notice} onDismiss={dismissNotice} />
      )}
      {error && <Toast message={errorMessage(error)} onDismiss={clearError} />}
      {isAskingToWatch && (
        <KnockedOutDialog
          title={outTitle}
          onRematch={rematch}
          onWatch={() => setWatchedGameId(gameId)}
          onHome={onHome}
        />
      )}
      {isIntroUp && (
        <IntroDialog
          mode={match.mode}
          note={
            matchCheat?.color ? `${playerNames[0]}是${factionName(matchCheat.color)}` : undefined
          }
          onStart={() => markIntroduced(match.mode.id)}
          onRules={() => {
            markIntroduced(match.mode.id);
            setShowRules(true);
          }}
        />
      )}
      {isApart && <KeepAwake />}
      {isApart && !isEnded && (askLeave || (isInRoom && online.isOver)) && (
        <LeaveDialog
          isOver={isInRoom && online.isOver}
          onLeave={leaveRoom}
          onStay={() => setAskLeave(false)}
          onComputer={
            isInRoom && online.isHost && isHeldUp
              ? () => {
                  setAskLeave(false);
                  online.letComputerPlay();
                }
              : undefined
          }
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
      {shownSideId && (
        <SidePiecesDialog
          match={match}
          factionId={shownSideId}
          onClose={() => setShownSideId(null)}
        />
      )}
      {showRules && (
        <RulesDialog
          mode={match.mode}
          showsIcons
          note={matchCheat ? `作弊：${describeCheat(matchCheat, seats)}` : undefined}
          onClose={() => setShowRules(false)}
        />
      )}
      {isEnded && showResult && (
        <ResultDialog
          match={match}
          playerNames={playerNames}
          isCheat={matchCheat !== null}
          onRematch={isApart ? (isInRoom && !online.isOver ? online.again : undefined) : rematch}
          isWaiting={isApart && online.wantsAgain}
          onHome={goHome}
          onViewBoard={() => setIsReviewing(true)}
        />
      )}
    </View>
  );
};
