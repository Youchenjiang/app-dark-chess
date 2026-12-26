/**
 * BoardView - The playable board for every mode
 *
 * Classic pieces sit inside cells; Three Kingdoms pieces sit on line crossings.
 * Both are laid out on the same grid of tap areas, so only the lines differ.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { useGameStore } from '../store/gameStore';
import { Player, playsHere } from '../store/seats';
import type { ReplayGame } from '../store/pastGames';
import { getPieceReach } from '../core/GameEngine';
import { getPieceGlyph } from '../core/glyphs';
import { Action, LastAction, Match, Piece } from '../core/types';
import { factionName } from '../ui/labels';
import { COLORS } from '../ui/theme';
import { BoardPiece, CapturedPiece, slideTime } from './BoardPiece';

const WOOD = require('../../assets/game/board.jpg');
const FRAME = 12;
const MAX_CELL = 110;

interface BoardViewProps {
  /** Space the board may use, frame included */
  width: number;
  height: number;
  /** Show this position instead of the game being played; nothing can be played on it */
  replay?: ReplayGame;
  /** Told which piece is picked up, or null */
  onSelect?: (piece: Piece | null) => void;
  /** Told when someone tries to move a piece that is not theirs */
  onNotOwn?: () => void;
  /** Ignore taps, for example while the computer plays */
  locked?: boolean;
}

export const BoardView: React.FC<BoardViewProps> = ({
  width,
  height,
  replay,
  onSelect,
  onNotOwn,
  locked = false,
}) => {
  const { flipPiece, movePiece, capturePiece, ...game } = useGameStore();
  const { match, history, seats, matchCheat } = replay ?? game;
  const suggestion = replay ? null : game.suggestion;
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  // A selection never outlives the turn it was made in
  const turnKey = `${match?.mode.id}-${match?.turnCount}-${match?.status}`;
  useEffect(() => setSelectedIndex(null), [turnKey]);

  const selectedPiece = selectedIndex === null ? null : (match?.board[selectedIndex] ?? null);
  useEffect(() => onSelect?.(selectedPiece), [onSelect, selectedPiece]);

  // Only a capture that was just played fades out, not one brought back by undo or continue
  const seenTurn = useRef(match?.turnCount ?? 0);
  const freshTurn = useRef(-1);
  const turnCount = match?.turnCount ?? 0;
  if (turnCount === seenTurn.current + 1) freshTurn.current = turnCount;
  seenTurn.current = turnCount;

  const targets = useMemo(() => {
    const result = new Map<number, 'move' | 'capture'>();
    if (!match || selectedIndex === null) return result;
    const reach = getPieceReach(match, selectedIndex);
    reach.moves.forEach(index => result.set(index, 'move'));
    reach.captures.forEach(index => result.set(index, 'capture'));
    return result;
  }, [match, selectedIndex]);

  if (!match) {
    return null;
  }

  const { rows, cols } = match.mode.gridDimensions;
  const cell = Math.max(
    1,
    Math.floor(Math.min((width - FRAME * 2) / cols, (height - FRAME * 2) / rows, MAX_CELL))
  );
  const pieceSize = Math.floor(cell * 0.86);
  const inset = (cell - pieceSize) / 2;
  const place = (index: number) => ({
    x: (index % cols) * cell + inset,
    y: Math.floor(index / cols) * cell + inset,
  });
  // Another phone does not say which side a face-down piece is on, and its back does not show it
  const colorOf = (piece: Piece) =>
    match.factions.find(f => f.id === piece.factionId)?.color ?? 'black';

  const isPeeking = matchCheat?.peeks ?? false;
  const ownFactionId = match.playerFactionMap[match.currentPlayerIndex] ?? null;
  // Other sides' pieces can be looked at, to see where they could go. They stay on the board and
  // get marks of their own shape, so it never looks like picking up a piece to play.
  const isInspecting = selectedPiece !== null && selectedPiece.factionId !== ownFactionId;

  const handleTap = (index: number) => {
    if (locked || replay || match.status === 'ended') return;

    const piece = match.board[index];
    const isOwn = piece !== null && piece.isRevealed && piece.factionId === ownFactionId;

    if (index === selectedIndex) {
      setSelectedIndex(null);
    } else if (isOwn) {
      setSelectedIndex(index);
    } else if (selectedIndex === null || isInspecting) {
      if (piece === null) {
        if (targets.has(index)) onNotOwn?.();
        setSelectedIndex(null);
      } else if (piece.isRevealed) {
        setSelectedIndex(index);
      } else {
        flipPiece(index);
      }
    } else if (piece === null) {
      movePiece(selectedIndex, index);
    } else if (piece.isRevealed) {
      capturePiece(selectedIndex, index);
    } else {
      // Tapping a face-down piece only drops the selection, so a slip never flips it
      setSelectedIndex(null);
    }
  };

  const last = match.lastAction;

  return (
    <View style={styles.frame}>
      <View style={styles.wood}>
        <Image source={WOOD} fadeDuration={0} resizeMode="cover" style={styles.woodPicture} />
      </View>
      <View style={{ width: cols * cell, height: rows * cell }}>
        <GridLines match={match} cell={cell} />

        {recentActions(match, history, seats).map(action => (
          <React.Fragment key={action.playerIndex}>
            <Marker index={action.fromIndex} cols={cols} cell={cell} style={styles.lastFrom} />
            <Marker
              testID={`last-action-${action.toIndex}`}
              index={action.toIndex}
              cols={cols}
              cell={cell}
              style={styles.lastTo}
            />
          </React.Fragment>
        ))}
        {selectedIndex !== null && !isInspecting && (
          <Marker
            testID="picked-up"
            index={selectedIndex}
            cols={cols}
            cell={cell}
            style={styles.selected}
          />
        )}

        {last?.captured && freshTurn.current === turnCount && (
          <CapturedPiece
            key={`captured-${last.captured.id}`}
            piece={last.captured}
            color={colorOf(last.captured)}
            size={pieceSize}
            hitAfter={slideTime(distance(place(last.fromIndex), place(last.toIndex)), pieceSize)}
            {...place(last.toIndex)}
          />
        )}
        {match.board.map(
          (piece, index) =>
            piece && (
              <BoardPiece
                key={piece.id}
                piece={piece}
                color={colorOf(piece)}
                size={pieceSize}
                isOnTop={index === last?.toIndex || index === selectedIndex}
                isSelected={index === selectedIndex && !isInspecting}
                isPeeked={isPeeking}
                isWinner={match.status === 'ended' && piece.factionId === match.winner}
                {...place(index)}
              />
            )
        )}

        {match.board.map((piece, index) => {
          const target = targets.get(index);
          return (
            <Pressable
              key={`tap-${index}`}
              testID={`cell-${index}`}
              accessibilityRole="button"
              accessibilityLabel={describeCell(match, piece, index, cols, target, isPeeking)}
              onPress={() => handleTap(index)}
              style={[
                styles.tapArea,
                {
                  width: cell,
                  height: cell,
                  left: (index % cols) * cell,
                  top: Math.floor(index / cols) * cell,
                },
              ]}
            >
              {isSuggested(suggestion, index) && (
                <View testID={`suggested-${index}`} style={[styles.suggested, dot(cell)]} />
              )}
              {isInspecting && index === selectedIndex && <Viewfinder cell={cell} />}
              {target === 'move' && (
                <View
                  testID={`target-${index}`}
                  style={
                    isInspecting
                      ? [styles.inspectDot, dot(cell * 0.2)]
                      : [styles.moveDot, dot(cell * 0.3)]
                  }
                />
              )}
              {target === 'capture' && (
                <View
                  testID={`target-${index}`}
                  style={[isInspecting ? styles.inspectRing : styles.captureRing, dot(cell * 0.98)]}
                />
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

function isSuggested(suggestion: Action | null, index: number): boolean {
  if (!suggestion) return false;
  return suggestion.type === 'flip'
    ? suggestion.pieceIndex === index
    : suggestion.fromIndex === index || suggestion.toIndex === index;
}

type Point = { x: number; y: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

const dot = (size: number) => ({ width: size, height: size, borderRadius: size / 2 });

function describeCell(
  match: Match,
  piece: Piece | null,
  index: number,
  cols: number,
  target?: 'move' | 'capture',
  isPeeking = false
): string {
  const where = `第${Math.floor(index / cols) + 1}排第${(index % cols) + 1}個`;
  const hint = target === 'move' ? '，走得到' : target === 'capture' ? '，吃得到' : '';
  if (piece === null) return `${where}，空位${hint}`;
  const color = match.factions.find(f => f.id === piece.factionId)?.color;
  if (!piece.isRevealed || !color) {
    const peeked = isPeeking && color ? `，偷看到${factionName(color)}${getPieceGlyph(piece)}` : '';
    return `${where}，還沒翻開${peeked}`;
  }
  return `${where}，${factionName(color)}${getPieceGlyph(piece)}${hint}`;
}

/**
 * What to mark as "just happened": the last action, and before it every action by others since
 * a person on this phone last played, so nobody has to catch each one as it happens
 */
function recentActions(match: Match, history: Match[], seats: Player[]): LastAction[] {
  const actions: LastAction[] = [];
  for (const state of [match, ...history.slice(-match.mode.playerCount).reverse()]) {
    const action = state.lastAction;
    if (!action || actions.some(a => a.playerIndex === action.playerIndex)) break;
    if (actions.length > 0 && playsHere(seats[action.playerIndex])) break;
    actions.push(action);
  }
  return actions;
}

interface MarkerProps {
  testID?: string;
  index: number;
  cols: number;
  cell: number;
  style: object;
}

/** Round highlight behind a position */
const Marker: React.FC<MarkerProps> = ({ testID, index, cols, cell, style }) => (
  <View
    testID={testID}
    style={[
      styles.marker,
      dot(cell),
      { left: (index % cols) * cell, top: Math.floor(index / cols) * cell },
      style,
    ]}
  />
);

/** Four corners around a piece that is only looked at */
const Viewfinder: React.FC<{ cell: number }> = ({ cell }) => {
  const arm = Math.round(cell * 0.24);
  return (
    <View testID="looked-at" style={styles.viewfinder}>
      {[styles.topLeft, styles.topRight, styles.bottomLeft, styles.bottomRight].map((corner, i) => (
        <View key={i} style={[styles.corner, { width: arm, height: arm }, corner]} />
      ))}
    </View>
  );
};

const GridLines: React.FC<{ match: Match; cell: number }> = ({ match, cell }) => {
  const { rows, cols } = match.mode.gridDimensions;
  // Crossings: lines run through the middle of the tap areas. Cells: lines run between them.
  const onCrossings = match.mode.id === 'three-kingdoms';
  const offset = onCrossings ? cell / 2 : 0;
  const rowLines = onCrossings ? rows : rows + 1;
  const colLines = onCrossings ? cols : cols + 1;
  const lineWidth = (colLines - 1) * cell;
  const lineHeight = (rowLines - 1) * cell;

  return (
    <>
      {Array.from({ length: rowLines }, (_, row) => (
        <View
          key={`row-${row}`}
          style={[
            styles.line,
            { left: offset, top: offset + row * cell - 1, width: lineWidth, height: 2 },
          ]}
        />
      ))}
      {Array.from({ length: colLines }, (_, col) => (
        <View
          key={`col-${col}`}
          style={[
            styles.line,
            { top: offset, left: offset + col * cell - 1, height: lineHeight, width: 2 },
          ]}
        />
      ))}
    </>
  );
};

const styles = StyleSheet.create({
  frame: {
    padding: FRAME,
    borderRadius: 12,
    backgroundColor: COLORS.boardFrame,
    // A shadow lifts the board off the table
    elevation: 6,
    shadowColor: '#2B1808',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
  },
  wood: {
    position: 'absolute',
    top: FRAME - 6,
    bottom: FRAME - 6,
    left: FRAME - 6,
    right: FRAME - 6,
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: COLORS.board,
  },
  woodPicture: { width: '100%', height: '100%' },
  line: { position: 'absolute', backgroundColor: COLORS.boardLine, opacity: 0.6 },
  marker: { position: 'absolute' },
  lastFrom: { backgroundColor: 'rgba(255, 246, 214, 0.55)' },
  lastTo: { backgroundColor: 'rgba(255, 246, 214, 0.95)' },
  /** Wider than the lifted piece, so the ring stays in view */
  selected: { backgroundColor: COLORS.select, transform: [{ scale: 1.1 }] },
  tapArea: { position: 'absolute', alignItems: 'center', justifyContent: 'center', zIndex: 3 },
  moveDot: {
    backgroundColor: COLORS.move,
    borderWidth: 2,
    borderColor: COLORS.pieceFace,
  },
  inspectDot: {
    backgroundColor: COLORS.pieceFace,
    borderWidth: 2,
    borderColor: COLORS.inspect,
  },
  inspectRing: { borderWidth: 3, borderStyle: 'dashed', borderColor: COLORS.inspect },
  viewfinder: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 },
  corner: { position: 'absolute', borderColor: COLORS.inspect },
  topLeft: { top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3 },
  topRight: { top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3 },
  bottomLeft: { bottom: 0, left: 0, borderBottomWidth: 3, borderLeftWidth: 3 },
  bottomRight: { bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3 },
  suggested: { position: 'absolute', borderWidth: 4, borderColor: COLORS.suggest },
  captureRing: { borderWidth: 4, borderColor: COLORS.capture },
});
