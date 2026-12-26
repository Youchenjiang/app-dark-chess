/**
 * SidePiecesDialog - What one side has captured, and what it has lost
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Match, Piece, PieceType } from '../core/types';
import { factionName } from '../ui/labels';
import { COLORS, MAX_READING_SCALE } from '../ui/theme';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { PieceDisc } from './PieceDisc';

/** Strongest first within a side, which also puts equal pieces next to each other */
const TYPE_ORDER: PieceType[] = ['King', 'Guard', 'Minister', 'Rook', 'Horse', 'Cannon', 'Pawn'];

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
  const colorOf = (piece: Piece) => match.factions.find(f => f.id === piece.factionId)!.color;
  const order = (piece: Piece) =>
    match.factions.findIndex(f => f.id === piece.factionId) * 10 + TYPE_ORDER.indexOf(piece.type);
  const lost = Object.values(match.capturedByFaction)
    .flat()
    .filter(piece => piece.factionId === factionId);
  const groups = [
    { id: 'taken', label: '吃了', pieces: match.capturedByFaction[factionId] },
    { id: 'lost', label: '被吃', pieces: lost },
  ];

  return (
    <Dialog
      title={factionName(color)}
      onClose={onClose}
      footer={<Button kind="primary" label="知道了" onPress={onClose} />}
    >
      {groups.map(({ id, label, pieces }) => (
        <View key={id} testID={id} style={styles.group}>
          <Text maxFontSizeMultiplier={MAX_READING_SCALE} style={styles.label}>
            {`${label} ${pieces.length}`}
          </Text>
          <View style={styles.pieces}>
            {[...pieces]
              .sort((a, b) => order(a) - order(b) || (a.glyph ?? '').localeCompare(b.glyph ?? ''))
              .map((piece, i) => (
                <PieceDisc
                  key={`${piece.id}-${i}`}
                  piece={piece}
                  color={colorOf(piece)}
                  size={38}
                  faceUp
                />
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
