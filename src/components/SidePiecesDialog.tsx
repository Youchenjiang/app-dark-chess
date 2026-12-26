/**
 * SidePiecesDialog - Which pieces of one side are gone, and which are still in the game
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Match, Piece, PieceType } from '../core/types';
import { factionName } from '../ui/labels';
import { COLORS, MAX_READING_SCALE } from '../ui/theme';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { PieceDisc } from './PieceDisc';

/** Strongest first, which also puts equal pieces next to each other */
const TYPE_ORDER: PieceType[] = ['King', 'Guard', 'Minister', 'Rook', 'Horse', 'Cannon', 'Pawn'];
const rank = (piece: Piece) => TYPE_ORDER.indexOf(piece.type);

interface SidePiecesDialogProps {
  match: Match;
  factionId: string;
  onClose: () => void;
}

export const SidePiecesDialog: React.FC<SidePiecesDialogProps> = ({
  match,
  factionId,
  onClose,
}) => {
  const { color } = match.factions.find(f => f.id === factionId)!;
  const isOfSide = (piece: Piece | null): piece is Piece => piece?.factionId === factionId;
  const groups = [
    { label: '被吃', pieces: Object.values(match.capturedByFaction).flat().filter(isOfSide) },
    { label: '還在', pieces: match.board.filter(isOfSide) },
  ].filter(({ pieces }) => pieces.length > 0);

  return (
    <Dialog
      title={factionName(color)}
      onClose={onClose}
      footer={<Button kind="primary" label="知道了" onPress={onClose} />}
    >
      {groups.map(({ label, pieces }) => (
        <View key={label} testID={label === '被吃' ? 'gone' : 'still-in'} style={styles.group}>
          <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.label}>
            {`${label} ${pieces.length}`}
          </Text>
          <View style={styles.pieces}>
            {[...pieces]
              .sort((a, b) => rank(a) - rank(b) || (a.glyph ?? '').localeCompare(b.glyph ?? ''))
              .map((piece, i) => (
                <PieceDisc key={`${piece.id}-${i}`} piece={piece} color={color} size={38} faceUp />
              ))}
          </View>
        </View>
      ))}
    </Dialog>
  );
};

const styles = StyleSheet.create({
  group: { marginBottom: 16, gap: 8 },
  label: { fontSize: 16, fontWeight: 'bold', color: COLORS.textMuted },
  pieces: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
