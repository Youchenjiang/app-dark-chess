/**
 * Plays the app the way a person does: through what is on the screen, with the real store
 */

import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import App from '../../App';
import { useGameStore } from '../../src/store/gameStore';
import { createInitialMatch } from '../../src/core/BoardGenerator';
import { GAME_MODES } from '../../src/core/GameModes';
import { GameMode, Match, Piece, PieceType } from '../../src/core/types';

let nextId = 0;
const piece = (type: PieceType, factionId: string, isRevealed = true): Piece => ({
  id: `p${nextId++}`,
  type,
  factionId,
  isRevealed,
  isDead: false,
});

function midGame(mode: GameMode, pieces: Record<number, Piece>, extra: Partial<Match> = {}): Match {
  const match = createInitialMatch(mode);
  const board = new Array(mode.boardSize).fill(null);
  Object.entries(pieces).forEach(([index, p]) => (board[Number(index)] = p));
  return {
    ...match,
    status: 'in-progress',
    playerFactionMap:
      mode.id === 'classic' ? { 0: 'red', 1: 'black' } : { 0: 'team-a', 1: 'team-b', 2: 'team-c' },
    board,
    turnCount: 10,
    ...extra,
  };
}

const tap = (index: number) => fireEvent.press(screen.getByTestId(`cell-${index}`));
const settle = () => act(() => jest.advanceTimersByTime(1000));

async function openGame(match?: Match) {
  render(<App />);
  await act(async () => {});
  fireEvent.press(screen.getByText('開始新的一局'));
  if (match) act(() => useGameStore.setState({ match, error: null }));
  settle();
}

beforeEach(() => {
  jest.useFakeTimers();
  useGameStore.setState({
    currentMode: GAME_MODES.threeKingdoms,
    opponent: 'people',
    level: 'normal',
    match: null,
    history: [],
    error: null,
  });
});
afterEach(() => jest.useRealTimers());

describe('Home', () => {
  it('should start the chosen mode', async () => {
    render(<App />);
    await act(async () => {});
    fireEvent.press(screen.getByText('經典暗棋'));
    fireEvent.press(screen.getByText('開始新的一局'));
    expect(useGameStore.getState().match?.mode.id).toBe('classic');
    expect(screen.getByTestId('cell-31')).toBeTruthy();
    expect(screen.queryByTestId('cell-32')).toBeNull();
  });

  it('should offer to continue a game left through the menu', async () => {
    await openGame();
    tap(0);
    const before = useGameStore.getState().match;
    fireEvent.press(screen.getByText('選單'));
    fireEvent.press(screen.getByText('繼續上一局（三國暗棋）'));
    expect(useGameStore.getState().match).toBe(before);
    expect(screen.getByTestId('cell-0')).toBeTruthy();
  });

  it('should show the rules of the chosen mode', async () => {
    render(<App />);
    await act(async () => {});
    fireEvent.press(screen.getByText('看玩法'));
    expect(screen.getByText('三國暗棋玩法')).toBeTruthy();
    fireEvent.press(screen.getByText('知道了'));
    fireEvent.press(screen.getByText('經典暗棋'));
    fireEvent.press(screen.getByText('看玩法'));
    expect(screen.getByText('經典暗棋玩法')).toBeTruthy();
  });
});

describe('Playing', () => {
  it('should flip a piece, give the player that side, and pass the turn', async () => {
    await openGame();
    expect(screen.getByTestId('turn-text').props.children).toBe('輪到玩家一');
    tap(0);
    settle();
    const { match } = useGameStore.getState();
    expect(match?.board[0]?.isRevealed).toBe(true);
    expect(match?.playerFactionMap[0]).toBe(match?.board[0]?.factionId);
    expect(screen.getByTestId('turn-text').props.children).toBe('輪到玩家二');
  });

  it('should show where a selected piece can go, then move it', async () => {
    await openGame(
      midGame(GAME_MODES.threeKingdoms, {
        0: piece('King', 'team-a'),
        3: piece('Rook', 'team-b'),
        10: piece('Pawn', 'team-a'),
        44: piece('Rook', 'team-c'),
      })
    );
    tap(0);
    expect(screen.getByTestId('target-1')).toBeTruthy();
    expect(screen.getByTestId('target-3')).toBeTruthy();
    expect(screen.queryByTestId('target-4')).toBeNull();
    expect(screen.queryByTestId('target-10')).toBeNull();

    tap(1);
    settle();
    expect(useGameStore.getState().match?.board[1]?.type).toBe('King');
    expect(screen.queryByTestId('target-3')).toBeNull();
    expect(screen.getByTestId('turn-text').props.children).toBe('輪到玩家二（紅方）');
  });

  it('should capture and keep the taken piece in view', async () => {
    await openGame(
      midGame(GAME_MODES.classic, {
        0: piece('Rook', 'red'),
        1: piece('Pawn', 'black'),
        20: piece('King', 'black'),
      })
    );
    tap(0);
    tap(1);
    settle();
    expect(useGameStore.getState().match?.capturedByFaction.red).toHaveLength(1);
    expect(screen.getByLabelText('被吃掉的棋子：紅方 0 顆，黑方 1 顆')).toBeTruthy();
  });

  it('should explain an illegal capture in plain words', async () => {
    await openGame(
      midGame(GAME_MODES.classic, { 0: piece('Pawn', 'red'), 1: piece('Rook', 'black') })
    );
    tap(0);
    tap(1);
    expect(screen.getByText('對方比較大，吃不了')).toBeTruthy();
    settle();
    settle();
    settle();
    expect(screen.queryByText('對方比較大，吃不了')).toBeNull();
  });

  it('should not flip a piece by accident while another is selected', async () => {
    await openGame(
      midGame(GAME_MODES.classic, { 0: piece('Rook', 'red'), 1: piece('Pawn', 'black', false) })
    );
    tap(0);
    tap(1);
    expect(useGameStore.getState().match?.board[1]?.isRevealed).toBe(false);
  });

  it('should say who an enemy piece belongs to when it is not your turn', async () => {
    await openGame(
      midGame(GAME_MODES.classic, { 0: piece('Rook', 'red'), 9: piece('Pawn', 'black') })
    );
    tap(9);
    expect(screen.getByText('這不是你的棋子')).toBeTruthy();
  });
});

describe('Restarting', () => {
  it('should ask before throwing away a game in progress', async () => {
    await openGame();
    tap(0);
    settle();
    const before = useGameStore.getState().match;
    fireEvent.press(screen.getByText('重新開始'));
    fireEvent.press(screen.getByText('繼續這一局'));
    expect(useGameStore.getState().match).toBe(before);

    fireEvent.press(screen.getByText('重新開始'));
    fireEvent.press(screen.getAllByText('重新開始')[1]);
    expect(useGameStore.getState().match?.turnCount ?? 0).toBe(0);
  });
});

describe('Against the computer', () => {
  it('should let both computers answer, then give the turn back', async () => {
    useGameStore.setState({ opponent: 'computer' });
    await openGame();
    expect(screen.getByTestId('turn-text').props.children).toBe('輪到你');
    tap(0);
    expect(screen.getByText('電腦在想下一步…')).toBeTruthy();

    // Taps do nothing while a computer is playing
    tap(1);
    expect(useGameStore.getState().match?.turnCount).toBe(1);

    settle();
    expect(useGameStore.getState().match?.turnCount).toBe(2);
    settle();
    expect(useGameStore.getState().match?.turnCount).toBe(3);
    expect(useGameStore.getState().match?.currentPlayerIndex).toBe(0);
    // Both computers' actions stay marked, the person's own no longer
    expect(screen.getAllByTestId(/^last-action-/)).toHaveLength(2);
    expect(screen.queryByTestId('last-action-0')).toBeNull();
    settle();
    expect(useGameStore.getState().match?.turnCount).toBe(3);
  });

  it('should play the game out after the person is knocked out', async () => {
    await openGame();
    act(() =>
      useGameStore.setState({
        seats: ['human', 'computer', 'computer'],
        match: midGame(
          GAME_MODES.threeKingdoms,
          { 0: piece('Rook', 'team-b'), 4: piece('Rook', 'team-c') },
          { activeFactions: ['team-b', 'team-c'], currentPlayerIndex: 1, currentFactionIndex: 0 }
        ),
      })
    );
    expect(screen.getByText('你出局了，看電腦下完這一局')).toBeTruthy();
    settle();
    expect(screen.getByText('電腦一贏了！')).toBeTruthy();
  });
});

describe('Undo', () => {
  it('should not replay an old capture when a later move is taken back', async () => {
    await openGame(
      midGame(GAME_MODES.classic, {
        0: piece('Rook', 'red'),
        1: piece('Pawn', 'black'),
        20: piece('King', 'black'),
      })
    );
    tap(0);
    tap(1);
    expect(screen.getByTestId('captured-piece')).toBeTruthy();
    settle();
    tap(20);
    tap(21);
    settle();
    fireEvent.press(screen.getByText('悔棋'));
    expect(useGameStore.getState().match?.lastAction?.type).toBe('capture');
    expect(screen.queryByTestId('captured-piece')).toBeNull();
  });

  it('should take back a move but never a flip', async () => {
    await openGame(
      midGame(GAME_MODES.classic, {
        0: piece('Rook', 'red'),
        20: piece('King', 'black'),
        31: piece('Pawn', 'black', false),
      })
    );
    const undoButton = () => screen.getByRole('button', { name: '悔棋' });
    expect(undoButton().props.accessibilityState.disabled).toBe(true);

    tap(0);
    tap(1);
    settle();
    expect(undoButton().props.accessibilityState.disabled).toBe(false);
    fireEvent.press(undoButton());
    settle();
    expect(useGameStore.getState().match?.board[0]?.type).toBe('Rook');
    expect(useGameStore.getState().match?.currentPlayerIndex).toBe(0);

    tap(31);
    settle();
    expect(undoButton().props.accessibilityState.disabled).toBe(true);
  });
});

describe('Ending', () => {
  const lastCapture = () =>
    midGame(GAME_MODES.classic, { 0: piece('Rook', 'red'), 1: piece('Pawn', 'black') });

  it('should announce the winner and start a rematch', async () => {
    await openGame(lastCapture());
    tap(0);
    tap(1);
    expect(screen.getByText('玩家一贏了！')).toBeTruthy();
    expect(screen.getByText('吃光了對手的棋子')).toBeTruthy();

    fireEvent.press(screen.getAllByText('再來一局')[1]);
    expect(useGameStore.getState().match?.status).toBe('waiting-first-flip');
    expect(screen.queryByText('玩家一贏了！')).toBeNull();
  });

  it('should let players look at the final board, which no longer reacts', async () => {
    await openGame(lastCapture());
    tap(0);
    tap(1);
    fireEvent.press(screen.getByText('看棋盤'));
    const ended = useGameStore.getState().match;
    tap(1);
    tap(2);
    expect(useGameStore.getState().match).toBe(ended);
  });

  it('should announce a draw', async () => {
    await openGame(
      midGame(
        GAME_MODES.threeKingdoms,
        { 0: piece('King', 'team-a'), 40: piece('Rook', 'team-b'), 44: piece('Rook', 'team-c') },
        { movesWithoutCapture: 1 }
      )
    );
    tap(0);
    tap(1);
    expect(screen.getByText('這局和棋')).toBeTruthy();
  });
});
