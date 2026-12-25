/**
 * GameScreen - Players, turn, board and captured pieces, sized to fit one phone screen
 */

import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { findUndoIndex, useGameStore } from '../store/gameStore';
import { BoardView } from '../components/BoardView';
import { Button } from '../components/Button';
import { CapturedTray } from '../components/CapturedTray';
import { Dialog } from '../components/Dialog';
import { PlayerStrip } from '../components/PlayerStrip';
import { ResultDialog } from '../components/ResultDialog';
import { RulesDialog } from '../components/RulesDialog';
import { Toast } from '../components/Toast';
import { TurnBanner } from '../components/TurnBanner';
import { errorMessage, getPlayerNames } from '../ui/labels';
import { COLORS } from '../ui/theme';

const SIDE_PADDING = 10;
/** Long enough to follow the last move before the computer answers */
const COMPUTER_PAUSE_MS = 700;
/** Everything except the board; only used until the real space has been measured */
const ESTIMATED_CHROME = 240;

export const GameScreen: React.FC<{ onHome: () => void }> = ({ onHome }) => {
  const { match, seats, history, newMatch, playComputerTurn, undo, error, clearError } =
    useGameStore();
  const window = useWindowDimensions();
  const [boardArea, setBoardArea] = useState<{ width: number; height: number } | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [askRestart, setAskRestart] = useState(false);
  const [viewedEnding, setViewedEnding] = useState<typeof match>(null);

  const isEnded = match?.status === 'ended';
  const isComputerTurn = !!match && !isEnded && seats[match.currentPlayerIndex] === 'computer';
  const ownFactionId = match?.playerFactionMap[0] ?? null;
  const isPersonOut =
    !!match &&
    seats.includes('computer') &&
    ownFactionId !== null &&
    !match.activeFactions.includes(ownFactionId);

  // Give each computer move time to be seen; hurry once nobody is waiting to play
  useEffect(() => {
    if (!isComputerTurn) return;
    const timer = setTimeout(playComputerTurn, isPersonOut ? 300 : COMPUTER_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [match, isComputerTurn, isPersonOut, playComputerTurn]);

  if (!match) {
    return null;
  }

  const contentWidth = window.width - SIDE_PADDING * 2;
  const area = boardArea ?? { width: contentWidth, height: window.height - ESTIMATED_CHROME };
  const playerNames = getPlayerNames(seats);
  const canUndo = !isEnded && findUndoIndex({ history, match, seats }) >= 0;

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Button compact label="選單" onPress={onHome} />
        <View style={styles.spacer} />
        <Button compact label="悔棋" disabled={!canUndo} onPress={undo} />
        <Button compact label="玩法" onPress={() => setShowRules(true)} />
        <Button
          compact
          label={isEnded ? '再來一局' : '重新開始'}
          onPress={isEnded || !match.turnCount ? newMatch : () => setAskRestart(true)}
        />
      </View>

      <PlayerStrip match={match} playerNames={playerNames} />
      <TurnBanner
        match={match}
        playerNames={playerNames}
        hint={
          isPersonOut && !isEnded
            ? '你出局了，看電腦下完這一局'
            : isComputerTurn
              ? '電腦在想下一步…'
              : undefined
        }
      />

      <View
        testID="board-area"
        style={styles.boardArea}
        onLayout={({ nativeEvent: { layout } }) =>
          setBoardArea({ width: layout.width, height: layout.height })
        }
      >
        <BoardView width={area.width} height={area.height} locked={isComputerTurn} />
      </View>

      <CapturedTray match={match} width={contentWidth} />

      {error && <Toast message={errorMessage(error)} onDismiss={clearError} />}
      {askRestart && (
        <Dialog
          title="要重新開始嗎？"
          onClose={() => setAskRestart(false)}
          footer={
            <>
              <Button
                kind="primary"
                label="重新開始"
                onPress={() => {
                  setAskRestart(false);
                  newMatch();
                }}
              />
              <Button label="繼續這一局" onPress={() => setAskRestart(false)} />
            </>
          }
        >
          <Text style={styles.dialogText}>這一局還沒下完，重新開始後就回不來了。</Text>
        </Dialog>
      )}
      {showRules && <RulesDialog modeId={match.mode.id} onClose={() => setShowRules(false)} />}
      {isEnded && viewedEnding !== match && (
        <ResultDialog
          match={match}
          playerNames={playerNames}
          onRematch={newMatch}
          onHome={onHome}
          onViewBoard={() => setViewedEnding(match)}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: SIDE_PADDING, paddingVertical: 8, gap: 7 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  spacer: { flex: 1 },
  dialogText: { fontSize: 16, lineHeight: 24, textAlign: 'center', color: COLORS.text },
  boardArea: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
