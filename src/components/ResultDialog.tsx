/**
 * ResultDialog - Who won, why, and what to do next
 */

import React from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Match, Piece } from '../core/types';
import { END_REASONS, countPieces, factionName, findPlayerByFaction } from '../ui/labels';
import { COLORS, FACTION_INK, MAX_READING_SCALE, SHORT_SCREEN } from '../ui/theme';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { PieceDisc } from './PieceDisc';

const PIECE_SIZE = 40;
/** As many as fit on one line of the narrowest phone */
const MAX_PIECES = 5;

interface ResultDialogProps {
  match: Match;
  playerNames: string[];
  /** A cheat game, which stays off the record */
  isCheat: boolean;
  /** Left out when there is nobody to play again with */
  onRematch?: () => void;
  /** Asked for another game, which starts once the others want it too */
  isWaiting?: boolean;
  onHome: () => void;
  onViewBoard: () => void;
}

export const ResultDialog: React.FC<ResultDialogProps> = ({
  match,
  playerNames,
  isCheat,
  onRematch,
  isWaiting = false,
  onHome,
  onViewBoard,
}) => {
  const isShort = useWindowDimensions().height < SHORT_SCREEN;
  const nameOf = (factionId: string) =>
    playerNames[findPlayerByFaction(match, factionId)] ?? '沒有人';
  // Captures only decide a game that ran out of them
  const isCounted = match.endReason === 'most-captures' || match.endReason === 'draw';
  const statusOf = (factionId: string) =>
    match.activeFactions.includes(factionId) ? `剩 ${countPieces(match, factionId)}` : '出局';
  const title = match.winner ? `${nameOf(match.winner)}贏了！` : '和棋';

  // The winner's last pieces, or for a draw one piece of everyone still playing
  const left = match.board.filter((p): p is Piece => p !== null);
  const pieces = match.winner
    ? left.filter(p => p.factionId === match.winner && p.isRevealed).slice(0, MAX_PIECES)
    : match.activeFactions.flatMap(id => left.find(p => p.factionId === id && p.isRevealed) ?? []);

  return (
    <Dialog
      title={title}
      onClose={onViewBoard}
      footer={
        <>
          {onRematch && (
            <Button
              kind="primary"
              label={isWaiting ? '等對手…' : '再來一局'}
              disabled={isWaiting}
              onPress={onRematch}
            />
          )}
          <Button label="回顧" onPress={onViewBoard} />
          <Button label="選單" onPress={onHome} />
        </>
      }
    >
      <View style={styles.pieces} importantForAccessibility="no-hide-descendants">
        {(isShort ? [] : pieces).map(piece => (
          <PieceDisc
            key={piece.id}
            piece={piece}
            color={match.factions.find(f => f.id === piece.factionId)!.color}
            size={PIECE_SIZE}
          />
        ))}
      </View>
      <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.reason}>
        {`${END_REASONS[match.endReason ?? 'draw']}${isCheat ? '（作弊，不計戰績）' : ''}`}
      </Text>
      {match.factions.map(faction => (
        <View key={faction.id} style={styles.row}>
          <Text
            maxFontSizeMultiplier={MAX_READING_SCALE}
            style={[styles.side, { color: FACTION_INK[faction.color] }]}
          >
            {factionName(faction.color)}
          </Text>
          <Text maxFontSizeMultiplier={MAX_READING_SCALE} numberOfLines={1} style={styles.name}>
            {nameOf(faction.id)}
          </Text>
          <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.stat}>
            {isCounted ? `吃 ${match.capturedByFaction[faction.id].length}` : statusOf(faction.id)}
          </Text>
        </View>
      ))}
    </Dialog>
  );
};

const styles = StyleSheet.create({
  pieces: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 10 },
  reason: { fontSize: 16, color: COLORS.textMuted, textAlign: 'center', marginBottom: 12 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
  },
  side: { minWidth: 56, fontSize: 17, fontWeight: 'bold' },
  name: { flex: 1, marginHorizontal: 4, fontSize: 16, color: COLORS.text },
  stat: { fontSize: 15, color: COLORS.text },
});
