/**
 * Plays the app the way a person does: through what is on the screen, with the real store
 */

import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet, Vibration } from 'react-native';
import { Audio } from 'expo-av';
import App from '../../App';
import { news, version } from '../../version.json';
import { HomeScreen } from '../../src/screens/HomeScreen';
import { FACTION_INK } from '../../src/ui/theme';
import { NO_CHEAT, useGameStore } from '../../src/store/gameStore';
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
const waitForResult = () => act(() => jest.advanceTimersByTime(2000));

/** From the home screen to the board */
const startGame = () => {
  fireEvent.press(screen.getByText('暗棋'));
  fireEvent.press(screen.getByText('開始'));
};
/** Change who sits to the left (0) or right (1) */
const sit = (index: number, name: string) => {
  fireEvent.press(within(screen.getByTestId(`seat-${index}`)).getByRole('button'));
  fireEvent.press(screen.getByRole('radio', { name }));
};

async function openGame(match?: Match) {
  render(<App />);
  await act(async () => {});
  startGame();
  if (match) act(() => useGameStore.setState({ match, error: null }));
  settle();
}

beforeEach(() => {
  jest.useFakeTimers();
  useGameStore.setState({
    others: ['friend', 'friend'],
    teamsUp: false,
    cheats: false,
    cheat: NO_CHEAT,
    matchCheat: null,
    sounds: true,
    vibrates: true,
    marksSides: false,
    pace: 'normal',
    introducedModeIds: ['three-kingdoms', 'classic'],
    match: null,
    history: [],
    error: null,
  });
});
afterEach(() => jest.useRealTimers());

describe('Home', () => {
  it('should open the table of a game, and start with whoever sits there', async () => {
    useGameStore.setState({ others: ['normal', 'normal'] });
    render(<App />);
    await act(async () => {});
    expect(screen.getByLabelText('三人成棋')).toBeTruthy();
    fireEvent.press(screen.getByText('暗棋'));
    expect(screen.getByLabelText('左邊：電腦普通')).toBeTruthy();
    expect(screen.getByLabelText('右邊：電腦普通')).toBeTruthy();
    fireEvent.press(screen.getByText('開始'));
    expect(useGameStore.getState().match?.mode.id).toBe('three-kingdoms');
    expect(useGameStore.getState().seats).toEqual(['you', 'normal', 'normal']);
  });

  it('should change one seat at a time, and keep somebody to play with', async () => {
    useGameStore.setState({ others: ['normal', 'normal'] });
    render(<App />);
    await act(async () => {});
    fireEvent.press(screen.getByText('暗棋'));
    sit(0, '朋友');
    sit(1, '電腦困難');
    expect(useGameStore.getState().others).toEqual(['friend', 'hard']);
    fireEvent.press(screen.getByLabelText('左邊：朋友'));
    fireEvent.press(screen.getByLabelText('關閉')); // Changes nothing
    sit(1, '空位');
    fireEvent.press(screen.getByLabelText('左邊：朋友'));
    expect(screen.queryByRole('radio', { name: '空位' })).toBeNull();
    fireEvent.press(screen.getByLabelText('關閉'));
    expect(screen.queryByText('更多')).toBeNull(); // Nothing to pick without a computer
    fireEvent.press(screen.getByText('開始'));
    expect(useGameStore.getState().match?.mode.id).toBe('classic');
    expect(screen.getByTestId('cell-31')).toBeTruthy();
    expect(screen.queryByTestId('cell-32')).toBeNull();
  });

  it('should keep rare choices behind one word, and say which are on', async () => {
    useGameStore.setState({ others: ['normal', 'normal'], records: {} });
    render(<App />);
    await act(async () => {});
    fireEvent.press(screen.getByText('暗棋'));
    fireEvent.press(screen.getByText('更多'));
    expect(screen.getByText('還沒下過')).toBeTruthy();
    const [teamsUp, cheats] = screen.getAllByText('開');
    fireEvent.press(teamsUp);
    fireEvent.press(cheats);
    expect(screen.getByText('不計戰績')).toBeTruthy();
    fireEvent.press(screen.getByText('完成'));
    expect(screen.getByText('聯手・作弊')).toBeTruthy();

    // One computer has nobody to team up with
    sit(0, '朋友');
    fireEvent.press(screen.getByText('作弊'));
    expect(screen.queryByText('電腦聯手')).toBeNull();
    expect(screen.getByText('你們偷看')).toBeTruthy();
  });

  it('should list every game it is given', () => {
    const onOpen = jest.fn();
    const Emblem = () => null;
    const games = ['跳棋', '軍棋'].map(name => ({ id: name, name, Emblem }));
    const ignore = () => {};
    render(
      <HomeScreen
        games={games}
        onOpen={onOpen}
        onJoin={ignore}
        onContinue={ignore}
        onPastGames={ignore}
        onSettings={ignore}
      />
    );
    fireEvent.press(screen.getByText('軍棋'));
    expect(onOpen).toHaveBeenCalledWith('軍棋');
    expect(screen.queryByText('繼續')).toBeNull();
  });

  it('should offer to continue a game left through the menu', async () => {
    await openGame();
    tap(0);
    const before = useGameStore.getState().match;
    fireEvent.press(screen.getByLabelText('選單'));
    fireEvent.press(screen.getByText('繼續暗棋'));
    expect(useGameStore.getState().match).toBe(before);
    expect(screen.getByTestId('cell-0')).toBeTruthy();
  });

  it('should ask before a new game replaces an unfinished one', async () => {
    await openGame();
    tap(0);
    const before = useGameStore.getState().match;
    fireEvent.press(screen.getByLabelText('選單'));
    fireEvent.press(screen.getByText('暗棋'));
    fireEvent.press(screen.getByText('新的一局'));
    fireEvent.press(screen.getByText('留著'));
    expect(useGameStore.getState().match).toBe(before);
    fireEvent.press(screen.getByText('新的一局'));
    fireEvent.press(screen.getByText('重新開始'));
    expect(useGameStore.getState().match).not.toBe(before);
    expect(screen.getByTestId('cell-0')).toBeTruthy();
  });

  it('should put a new game first once the choices are not those of the unfinished one', async () => {
    useGameStore.setState({ others: ['normal', 'normal'], teamsUp: false, cheats: false });
    await openGame();
    tap(0);
    const before = useGameStore.getState().match;
    fireEvent.press(screen.getByLabelText('選單'));
    fireEvent.press(screen.getByText('暗棋'));
    const buttons = () => screen.getAllByText(/^(繼續|新的一局)$/).map(text => text.props.children);
    const [usual, changed] = [
      ['繼續', '新的一局'],
      ['新的一局', '繼續'],
    ];
    const choose = (choices: Partial<ReturnType<typeof useGameStore.getState>>) =>
      act(() => useGameStore.setState(choices));
    expect(buttons()).toEqual(usual);
    choose({ others: ['friend', 'hard'] });
    expect(buttons()).toEqual(changed);
    choose({ others: ['normal', 'empty'] });
    expect(buttons()).toEqual(changed);
    choose({ others: ['normal', 'normal'], teamsUp: true });
    expect(buttons()).toEqual(changed);
    choose({ teamsUp: false, cheats: true });
    expect(buttons()).toEqual(changed);
    choose({ cheats: false });
    expect(buttons()).toEqual(usual);

    // The unfinished game goes on as it was, whatever was chosen
    choose({ others: ['hard', 'hard'] });
    fireEvent.press(screen.getByText('繼續'));
    expect(useGameStore.getState().match).toBe(before);
    expect(useGameStore.getState().seats).toEqual(['you', 'normal', 'normal']);
  });

  it('should show the rules of the chosen mode', async () => {
    render(<App />);
    await act(async () => {});
    fireEvent.press(screen.getByLabelText('玩法'));
    fireEvent.press(screen.getByLabelText('傌馬'));
    expect(screen.getByLabelText(/^傌馬：走日字/)).toBeTruthy();
    // The exact rules are one tap away
    expect(screen.queryByText(/60 步沒人吃子/)).toBeNull();
    fireEvent.press(screen.getByText('詳細'));
    expect(screen.getByText('60 步沒人吃子，吃最多的贏')).toBeTruthy();
    fireEvent.press(screen.getByText('知道了'));
    act(() => useGameStore.getState().setOther(1, 'empty'));
    fireEvent.press(screen.getByLabelText('玩法'));
    expect(screen.getByText('大吃小，一樣大也能吃')).toBeTruthy();
  });
});

describe('First game', () => {
  it('should introduce each mode once', async () => {
    useGameStore.setState({ introducedModeIds: [] });
    await openGame();
    expect(screen.getByText('開始玩')).toBeTruthy();
    fireEvent.press(screen.getByText('開始玩'));
    expect(screen.queryByText('開始玩')).toBeNull();
    tap(0);
    fireEvent.press(screen.getByLabelText('重來'));
    fireEvent.press(screen.getByText('重新開始'));
    expect(screen.queryByText('開始玩')).toBeNull();

    fireEvent.press(screen.getByLabelText('選單'));
    fireEvent.press(screen.getByText('暗棋'));
    sit(1, '空位');
    fireEvent.press(screen.getByText('開始'));
    expect(screen.getByText('大吃小，一樣大也能吃')).toBeTruthy();
    fireEvent.press(screen.getByText('開始玩'));
    expect(screen.queryByText('大吃小，一樣大也能吃')).toBeNull();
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
    expect(screen.getByTestId('turn-text').props.children).toBe('輪到玩家二');
  });

  it('should capture, and list what each side took and lost', async () => {
    await openGame(
      midGame(GAME_MODES.classic, {
        0: piece('Rook', 'red'),
        1: piece('Pawn', 'black'),
        20: piece('King', 'black'),
      })
    );
    const buzz = jest.spyOn(Vibration, 'vibrate').mockImplementation(() => {});
    tap(0);
    tap(1);
    settle();
    expect(buzz).toHaveBeenCalledTimes(1);
    buzz.mockRestore();
    expect(useGameStore.getState().match?.capturedByFaction.red).toHaveLength(1);

    fireEvent.press(screen.getByLabelText('黑方，玩家二，剩 1 顆'));
    expect(within(screen.getByTestId('lost')).getByText('卒')).toBeTruthy();
    expect(within(screen.getByTestId('taken')).getByText('吃了 0')).toBeTruthy();
    fireEvent.press(screen.getByText('知道了'));
    expect(screen.queryByTestId('lost')).toBeNull();

    fireEvent.press(screen.getByLabelText('紅方，玩家一，剩 1 顆'));
    const taken = within(screen.getByTestId('taken'));
    expect(taken.getByText('吃了 1')).toBeTruthy();
    // In the colour of the side it was taken from
    expect(StyleSheet.flatten(taken.getByText('卒').props.style).color).toBe(FACTION_INK.black);
    fireEvent.press(screen.getByText('知道了'));
  });

  it('should explain an illegal capture in plain words', async () => {
    await openGame(
      midGame(GAME_MODES.classic, { 0: piece('Pawn', 'red'), 1: piece('Rook', 'black') })
    );
    tap(0);
    tap(1);
    expect(screen.getByText('對方比較大')).toBeTruthy();
    settle();
    settle();
    settle();
    expect(screen.queryByText('對方比較大')).toBeNull();
  });

  it('should not flip a piece by accident while another is selected', async () => {
    await openGame(
      midGame(GAME_MODES.classic, { 0: piece('Rook', 'red'), 1: piece('Pawn', 'black', false) })
    );
    tap(0);
    tap(1);
    expect(useGameStore.getState().match?.board[1]?.isRevealed).toBe(false);
  });

  it('should show where an enemy piece could go without letting it be played', async () => {
    await openGame(
      midGame(GAME_MODES.threeKingdoms, {
        0: piece('King', 'team-a'),
        2: piece('Horse', 'team-b'),
        11: piece('Pawn', 'team-a'),
        30: piece('Rook', 'team-c', false),
      })
    );
    const before = useGameStore.getState().match;
    tap(2);
    expect(screen.getByText('對手的傌，能吃圈起來的')).toBeTruthy();
    expect(screen.getByTestId('target-11')).toBeTruthy(); // It threatens the pawn
    expect(screen.getByTestId('target-13')).toBeTruthy();
    // Looked at, not picked up
    expect(screen.getByTestId('looked-at')).toBeTruthy();
    expect(screen.queryByTestId('picked-up')).toBeNull();
    tap(13);
    expect(screen.getByText('這是對手的棋')).toBeTruthy();
    expect(screen.queryByTestId('target-11')).toBeNull();
    expect(useGameStore.getState().match).toBe(before);

    // From looking at an enemy straight to one's own piece, or to a flip
    tap(2);
    tap(0);
    expect(screen.getByTestId('picked-up')).toBeTruthy();
    expect(screen.queryByTestId('looked-at')).toBeNull();
    expect(screen.getByTestId('target-1')).toBeTruthy();
    tap(0);
    tap(2);
    tap(30);
    expect(useGameStore.getState().match?.board[30]?.isRevealed).toBe(true);
  });
});

describe('Restarting', () => {
  it('should ask before throwing away a game in progress', async () => {
    await openGame();
    tap(0);
    settle();
    const before = useGameStore.getState().match;
    fireEvent.press(screen.getByLabelText('重來'));
    fireEvent.press(screen.getByText('留著'));
    expect(useGameStore.getState().match).toBe(before);

    fireEvent.press(screen.getByLabelText('重來'));
    fireEvent.press(screen.getByText('重新開始'));
    expect(useGameStore.getState().match?.turnCount ?? 0).toBe(0);
  });
});

describe('Against the computer', () => {
  it('should let both computers answer, then give the turn back', async () => {
    useGameStore.setState({ others: ['normal', 'normal'] });
    await openGame();
    expect(screen.getByTestId('turn-text').props.children).toBe('輪到你');
    tap(0);
    expect(screen.getByText('電腦在想…')).toBeTruthy();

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
        seats: ['you', 'normal', 'normal'],
        match: midGame(
          GAME_MODES.threeKingdoms,
          { 0: piece('Rook', 'team-b'), 4: piece('Rook', 'team-c') },
          { activeFactions: ['team-b', 'team-c'], currentPlayerIndex: 1, currentFactionIndex: 0 }
        ),
      })
    );
    // The computers wait until the person has chosen to watch
    settle();
    expect(screen.getAllByText('你出局了')[0]).toBeTruthy();
    expect(useGameStore.getState().match?.status).toBe('in-progress');
    fireEvent.press(screen.getByText('看完這局'));
    expect(screen.getByText('你出局了')).toBeTruthy();
    settle();
    waitForResult();
    expect(screen.getByText('電腦一贏了！')).toBeTruthy();
  });
});

describe('A friend and a computer', () => {
  it('should pass the turn round, take back a move, and stop only once both people are out', async () => {
    useGameStore.setState({ others: ['friend', 'normal'], records: {} });
    await openGame(
      midGame(GAME_MODES.threeKingdoms, {
        0: piece('King', 'team-a'),
        22: piece('Pawn', 'team-b'),
        40: piece('Guard', 'team-c'),
        44: piece('Guard', 'team-c'),
      })
    );
    const turn = () => useGameStore.getState().match?.currentPlayerIndex;
    expect(screen.getByTestId('turn-text').props.children).toBe('輪到玩家一');
    tap(0);
    tap(1);
    settle();
    expect(turn()).toBe(1);
    fireEvent.press(screen.getByRole('button', { name: '提示' }));
    expect(useGameStore.getState().suggestion).not.toBeNull();
    const before = useGameStore.getState().match;
    tap(22);
    tap(21);
    expect(screen.getByText('電腦在想…')).toBeTruthy();
    settle();
    expect(turn()).toBe(0);
    fireEvent.press(screen.getByRole('button', { name: '悔棋' }));
    expect(useGameStore.getState().match).toBe(before); // Back to the friend, past the computer

    // One person out: the other plays on
    const isOut = (ids: string[]) =>
      act(() =>
        useGameStore.setState({
          match: midGame(
            GAME_MODES.threeKingdoms,
            { 0: piece('King', 'team-b'), 4: piece('Rook', 'team-c'), 40: piece('Rook', 'team-c') },
            { activeFactions: ids, currentPlayerIndex: ids.length, currentFactionIndex: 0 }
          ),
        })
      );
    isOut(['team-b', 'team-c']);
    act(() =>
      useGameStore.setState({
        match: { ...useGameStore.getState().match!, currentPlayerIndex: 1 },
      })
    );
    settle();
    expect(turn()).toBe(1);
    expect(screen.queryByText('看完這局')).toBeNull();
    expect(useGameStore.getState().records).toEqual({});
  });
});

describe('Side colours', () => {
  it('should draw each side in its own colour, on the board and on its player card', async () => {
    await openGame(
      midGame(GAME_MODES.threeKingdoms, {
        0: piece('King', 'team-a'),
        12: piece('Rook', 'team-b'),
        44: piece('Guard', 'team-c'),
      })
    );
    const inkOf = (text: string) => StyleSheet.flatten(screen.getByText(text).props.style).color;
    expect([inkOf('將'), inkOf('俥'), inkOf('士')]).toEqual([
      FACTION_INK.green,
      FACTION_INK.red,
      FACTION_INK.black,
    ]);
    // Whoever plays now is filled in with their colour instead
    expect(StyleSheet.flatten(screen.getByTestId('player-0').props.style)).toMatchObject({
      backgroundColor: FACTION_INK.green,
    });
    expect([inkOf('紅方'), inkOf('黑方')]).toEqual([FACTION_INK.red, FACTION_INK.black]);
  });
});

describe('Cheat mode', () => {
  it('should start with the picked side and order, and say so', async () => {
    useGameStore.setState({ others: ['normal', 'normal'], introducedModeIds: [], records: {} });
    render(<App />);
    await act(async () => {});
    fireEvent.press(screen.getByText('暗棋'));
    fireEvent.press(screen.getByText('更多'));
    fireEvent.press(screen.getAllByText('開')[1]);
    fireEvent.press(screen.getByText('綠'));
    fireEvent.press(screen.getByText('第三'));
    expect(screen.getByText('不計戰績')).toBeTruthy();
    fireEvent.press(screen.getByText('完成'));

    fireEvent.press(screen.getByText('開始'));
    expect(screen.getByText(/你是綠方/)).toBeTruthy();
    act(() => jest.advanceTimersByTime(5000));
    expect(useGameStore.getState().match?.turnCount ?? 0).toBe(0); // Waits for the introduction
    fireEvent.press(screen.getByText('開始玩'));
    for (let i = 0; i < 2; i++) act(() => jest.advanceTimersByTime(800));
    expect(screen.getByTestId('turn-text').props.children).toBe('輪到你');

    // Nothing of their own to take back yet, so undo has nothing to explain either
    fireEvent.press(screen.getByRole('button', { name: '悔棋' }));
    expect(screen.queryByText('翻棋不能悔棋')).toBeNull();
    fireEvent.press(screen.getByLabelText('玩法'));
    expect(screen.getByText('作弊：你是綠方，第三個走')).toBeTruthy();
  });

  it('should show the face-down pieces only to a person who picked that', async () => {
    useGameStore.setState({ others: ['normal', 'normal'] });
    await openGame();
    expect(screen.queryAllByTestId(/^peek-/)).toHaveLength(0);
    fireEvent.press(screen.getByLabelText('選單'));

    act(() => useGameStore.setState({ cheats: true, cheat: { ...NO_CHEAT, computerPeeks: true } }));
    startGame();
    settle();
    expect(screen.queryAllByTestId(/^peek-/)).toHaveLength(0);
    tap(0);
    expect(screen.getByText('電腦在想…')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('玩法'));
    expect(screen.getByText('作弊：第一個走，電腦偷看暗棋')).toBeTruthy();
    fireEvent.press(screen.getByText('知道了'));
    fireEvent.press(screen.getByLabelText('選單'));

    fireEvent.press(screen.getByText('暗棋'));
    fireEvent.press(screen.getByText('作弊'));
    fireEvent.press(screen.getAllByText('開')[2]); // After teamed-up computers and cheating
    fireEvent.press(screen.getByText('完成'));
    fireEvent.press(screen.getByText('新的一局'));
    fireEvent.press(screen.getByText('重新開始'));
    settle();
    expect(screen.queryAllByTestId(/^peek-/)).toHaveLength(32);
    expect(screen.getByLabelText(/^第1排第1個，還沒翻開，偷看到.方.$/)).toBeTruthy();
    tap(0);
    settle();
    expect(useGameStore.getState().match?.board[0]?.isRevealed).toBe(true);
  });

  it('should offer only what the mode has, and nothing between people', async () => {
    useGameStore.setState({ others: ['normal', 'empty'] });
    render(<App />);
    await act(async () => {});
    fireEvent.press(screen.getByText('暗棋'));
    fireEvent.press(screen.getByText('更多'));
    fireEvent.press(screen.getByText('開'));
    expect(screen.getByText('紅')).toBeTruthy();
    expect(screen.queryByText('綠')).toBeNull();
    expect(screen.queryByText('第三')).toBeNull();
    fireEvent.press(screen.getByText('完成'));
    sit(0, '朋友');
    expect(screen.queryByText('作弊')).toBeNull();
  });
});

describe('Settings', () => {
  it('should say which version this is, and what is new in it', async () => {
    render(<App />);
    await act(async () => {});
    fireEvent.press(screen.getByLabelText('設定'));
    fireEvent.press(screen.getByText(`三人成棋 ${version}`));
    expect(screen.getByText(`${version} 更新`)).toBeTruthy();
    news.forEach(line => expect(screen.getByText(line)).toBeTruthy());
    fireEvent.press(screen.getByText('知道了'));
    expect(screen.queryByText(`${version} 更新`)).toBeNull();
  });

  it('should put marks on the pieces only when asked to, on the sample and in the menu', async () => {
    render(<App />);
    await act(async () => {});
    const painted = () =>
      screen.root.findAll(
        (node: any) =>
          typeof node.type === 'string' && StyleSheet.flatten(node.props.style)?.borderRadius === 1
      ).length;
    expect(painted()).toBe(0);
    fireEvent.press(screen.getByLabelText('設定'));
    expect(painted()).toBe(0);
    const marks = within(screen.getByLabelText('棋子記號'));
    fireEvent.press(marks.getByText('開'));
    expect(painted()).toBe(1);
    fireEvent.press(screen.getByText('完成'));
    expect(painted()).toBe(1); // The square on the green stone of 黑白棋
    fireEvent.press(screen.getByLabelText('設定'));
    fireEvent.press(within(screen.getByLabelText('棋子記號')).getByText('關'));
    expect(painted()).toBe(0);
  });

  it('should turn sound and vibration off, and set how long computers wait', async () => {
    useGameStore.setState({ others: ['normal', 'normal'] });
    render(<App />);
    await act(async () => {});
    fireEvent.press(screen.getByLabelText('設定'));
    const [soundOff, vibrationOff] = screen.getAllByText('關');
    fireEvent.press(soundOff);
    fireEvent.press(vibrationOff);
    fireEvent.press(screen.getByText('快'));
    expect(useGameStore.getState()).toMatchObject({ sounds: false, vibrates: false, pace: 'fast' });

    fireEvent.press(screen.getByText('完成'));
    startGame();
    tap(0);
    act(() => jest.advanceTimersByTime(450));
    expect(useGameStore.getState().match?.turnCount).toBe(2);
  });
});

describe('Sound', () => {
  it('should play what happened, once, and the win at the end', async () => {
    const heard: string[] = [];
    const names = ['flip', 'move', 'capture', 'win'];
    render(<App />); // Loads the sounds, the first time only
    await act(async () => {});
    const loaded = await Promise.all(
      (Audio.Sound.createAsync as jest.Mock).mock.results.map(result => result.value)
    );
    loaded.forEach(({ sound }, i) =>
      sound.replayAsync.mockImplementation(async () => heard.push(names[i]))
    );
    startGame();
    act(() =>
      useGameStore.setState({
        match: midGame(GAME_MODES.classic, {
          0: piece('Rook', 'red'),
          2: piece('Pawn', 'black'),
          31: piece('Horse', 'black', false),
        }),
      })
    );
    const act2 = async (press: () => void) => {
      press();
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
    };
    await act2(() => tap(31));
    await act2(() => {
      tap(31);
      tap(30);
    });
    expect(heard).toEqual(['flip', 'move']);
    act(() =>
      useGameStore.setState({
        match: midGame(GAME_MODES.classic, { 0: piece('Rook', 'red'), 1: piece('Pawn', 'black') }),
      })
    );
    await act2(() => {
      tap(0);
      tap(1);
    });
    expect(heard).toEqual(['flip', 'move', 'capture', 'win']);
  });
});

describe('Who has which side', () => {
  it('should tell each person their side, and explain a side that is taken', async () => {
    await openGame();
    const indexOf = (factionId: string) =>
      useGameStore
        .getState()
        .match!.board.findIndex(p => p && !p.isRevealed && p.factionId === factionId);
    tap(indexOf('team-a'));
    expect(screen.getByText('玩家一是綠方')).toBeTruthy();
    tap(indexOf('team-a'));
    expect(screen.getByText('綠方有人了，玩家二下輪再翻')).toBeTruthy();
    tap(indexOf('team-b')); // The last side goes to player two without another flip
    expect(screen.getByText('玩家二是黑方，玩家三是紅方')).toBeTruthy();

    // Old news is not repeated when players come back from the menu
    fireEvent.press(screen.getByLabelText('選單'));
    fireEvent.press(screen.getByText('繼續暗棋'));
    expect(screen.queryByText('玩家二是黑方，玩家三是紅方')).toBeNull();
  });
});

describe('What the others did', () => {
  it('should replace the general hint once the game is under way', async () => {
    await openGame(
      midGame(GAME_MODES.threeKingdoms, {
        0: piece('King', 'team-a'),
        2: piece('Pawn', 'team-a'),
        12: piece('Rook', 'team-b'),
        44: piece('Rook', 'team-c'),
      })
    );
    tap(0);
    tap(1);
    tap(12);
    tap(2);
    expect(screen.getByText('玩家一走將　玩家二俥吃卒')).toBeTruthy();
  });
});

describe('Screen reader', () => {
  it('should read out what was played and whose turn it is', async () => {
    await openGame(
      midGame(GAME_MODES.classic, { 0: piece('Rook', 'red'), 6: piece('Pawn', 'black') })
    );
    tap(0);
    tap(1);
    expect(screen.getByLabelText('玩家一走俥。輪到玩家二（黑方）。玩家一走俥')).toBeTruthy();
    expect(screen.getByLabelText('第1排第2個，紅方俥')).toBeTruthy();
  });
});

describe('Help while playing', () => {
  it('should say how the picked-up piece moves', async () => {
    await openGame(
      midGame(GAME_MODES.threeKingdoms, {
        22: piece('Cannon', 'team-a'),
        0: piece('Rook', 'team-b'),
        44: piece('Rook', 'team-c'),
      })
    );
    tap(22);
    expect(screen.getByText('包：隔一顆才能吃')).toBeTruthy();
    tap(22);
    expect(screen.queryByText('包：隔一顆才能吃')).toBeNull();
  });

  it('should suggest an action and drop the suggestion once something is played', async () => {
    await openGame(
      midGame(GAME_MODES.threeKingdoms, {
        0: piece('King', 'team-a'),
        3: piece('Rook', 'team-b'),
        44: piece('Guard', 'team-c'),
      })
    );
    fireEvent.press(screen.getByLabelText('提示'));
    expect(screen.getByText('將吃俥')).toBeTruthy();
    expect(screen.getByTestId('suggested-0')).toBeTruthy();
    expect(screen.getByTestId('suggested-3')).toBeTruthy();
    tap(0);
    tap(1);
    expect(screen.queryByTestId('suggested-3')).toBeNull();
  });

  it('should announce a side that is knocked out while the others play on', async () => {
    await openGame(
      midGame(GAME_MODES.threeKingdoms, {
        0: piece('King', 'team-a'),
        3: piece('Rook', 'team-b'),
        44: piece('Guard', 'team-c'),
      })
    );
    tap(0);
    tap(3);
    expect(screen.getByText('玩家二出局')).toBeTruthy();
    settle();
    settle();
    settle();
    expect(screen.queryByText('玩家二出局')).toBeNull();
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
    fireEvent.press(screen.getByLabelText('悔棋'));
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
    fireEvent.press(undoButton()); // Off, but it says why
    expect(screen.getByText('翻棋不能悔棋')).toBeTruthy();
    expect(useGameStore.getState().match?.board[31]?.isRevealed).toBe(true);
  });
});

describe('Ending', () => {
  it("should not show where last game's pieces went when a new game starts", async () => {
    await openGame();
    for (const index of [0, 1, 3, 4]) {
      tap(index);
      settle();
    }
    const faces = () => screen.queryAllByText(/^[帥將仕士相象俥車傌馬炮包兵卒]$/);
    expect(faces()).toHaveLength(4);
    fireEvent.press(screen.getByLabelText('重來'));
    fireEvent.press(screen.getByText('重新開始'));
    expect(faces()).toHaveLength(0); // At once, not after an animation
  });

  it('should start again with the same kind of game, whatever the menu says now', async () => {
    useGameStore.setState({ others: ['friend', 'empty'] });
    await openGame();
    tap(0);
    fireEvent.press(screen.getByLabelText('選單'));
    act(() => useGameStore.getState().setOther(1, 'friend'));
    fireEvent.press(screen.getByText('繼續暗棋'));
    fireEvent.press(screen.getByLabelText('重來'));
    fireEvent.press(screen.getByText('重新開始'));
    expect(useGameStore.getState().match?.mode.id).toBe('classic');
  });

  const lastCapture = () =>
    midGame(GAME_MODES.classic, { 0: piece('Rook', 'red'), 1: piece('Pawn', 'black') });

  it('should announce the winner and start a rematch', async () => {
    await openGame(lastCapture());
    tap(0);
    tap(1);
    waitForResult();
    expect(screen.getByText('玩家一贏了！')).toBeTruthy();
    expect(screen.getByText('吃光對手')).toBeTruthy();

    fireEvent.press(screen.getByText('再來一局'));
    expect(useGameStore.getState().match?.status).toBe('waiting-first-flip');
    expect(screen.queryByText('玩家一贏了！')).toBeNull();
  });

  it('should step back and forth through a finished game', async () => {
    await openGame(
      midGame(GAME_MODES.classic, { 0: piece('Rook', 'red'), 6: piece('Pawn', 'black') })
    );
    tap(0);
    tap(1);
    settle();
    tap(6);
    tap(2);
    settle();
    tap(1);
    tap(2);
    waitForResult();
    fireEvent.press(screen.getByText('回顧'));
    expect(screen.getByText(/^3／3 步/)).toBeTruthy();
    expect(screen.getByText('3／3 步　玩家一俥吃卒')).toBeTruthy();

    fireEvent.press(screen.getByLabelText('上一步'));
    settle();
    expect(screen.getByText('2／3 步　玩家二走卒')).toBeTruthy();
    expect(screen.getByLabelText('第1排第3個，黑方卒')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('上一步'));
    fireEvent.press(screen.getByLabelText('上一步'));
    expect(screen.getByLabelText('第1排第1個，紅方俥')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('上一步')); // Already at the start
    expect(screen.getByText(/^0／3 步/)).toBeTruthy();

    const ended = useGameStore.getState().match;
    tap(0);
    tap(1);
    settle();
    expect(useGameStore.getState().match).toBe(ended);

    fireEvent.press(screen.getByLabelText('再玩'));
    expect(screen.getByTestId('turn-text').props.children).toBe('輪到玩家一');
  });

  it('should play the game back by itself, and pause when asked', async () => {
    await openGame(
      midGame(
        GAME_MODES.classic,
        { 0: piece('Rook', 'red'), 1: piece('Pawn', 'black'), 3: piece('Pawn', 'black') },
        { turnCount: 0 }
      )
    );
    tap(0);
    tap(1);
    tap(3);
    tap(2);
    tap(1);
    tap(2);
    waitForResult();
    fireEvent.press(screen.getByText('回顧'));
    const playFor = (steps: number) => {
      for (let i = 0; i < steps; i++) act(() => jest.advanceTimersByTime(800));
    };

    fireEvent.press(screen.getByLabelText('播放')); // From the end, so it starts over
    expect(screen.getByText(/^0／3 步/)).toBeTruthy();
    playFor(1);
    expect(screen.getByText(/^1／3 步/)).toBeTruthy();
    fireEvent.press(screen.getByLabelText('暫停'));
    playFor(3);
    expect(screen.getByText(/^1／3 步/)).toBeTruthy();

    fireEvent.press(screen.getByLabelText('播放')); // Goes on from here
    playFor(4);
    expect(screen.getByText(/^3／3 步/)).toBeTruthy();
    expect(screen.getByLabelText('播放')).toBeTruthy();

    fireEvent.press(screen.getByLabelText('播放'));
    playFor(1);
    fireEvent.press(screen.getByLabelText('下一步')); // Stepping by hand stops it
    playFor(3);
    expect(screen.getByText(/^2／3 步/)).toBeTruthy();
    fireEvent.press(screen.getByLabelText('從頭'));
    expect(screen.getByText(/^0／3 步/)).toBeTruthy();
  });

  it('should let players look at the final board, which no longer reacts', async () => {
    await openGame(lastCapture());
    tap(0);
    tap(1);
    waitForResult();
    fireEvent.press(screen.getByText('回顧'));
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
    waitForResult();
    expect(screen.getByText('和棋')).toBeTruthy();
  });

  it('should warn before captures are counted, then name whoever has the most', async () => {
    const taken = piece('Pawn', 'team-a');
    await openGame(
      midGame(
        GAME_MODES.threeKingdoms,
        { 0: piece('King', 'team-a'), 40: piece('Rook', 'team-b'), 44: piece('Rook', 'team-c') },
        {
          movesWithoutCapture: 11,
          capturedByFaction: { 'team-a': [], 'team-b': [taken], 'team-c': [] },
        }
      )
    );
    expect(screen.getByLabelText('紅方，玩家二，剩 1 顆，領先')).toBeTruthy();
    tap(0);
    tap(1);
    expect(screen.getByText('再 10 步結算，玩家二領先')).toBeTruthy();

    act(() =>
      useGameStore.setState({
        match: { ...useGameStore.getState().match!, movesWithoutCapture: 1 },
      })
    );
    tap(40);
    tap(35);
    waitForResult();
    expect(screen.getByText('玩家二贏了！')).toBeTruthy();
    expect(screen.getByText('60 步沒人吃子，吃最多的贏')).toBeTruthy();
  });

  it('should keep the height of the cards whatever is written on them', async () => {
    await openGame();
    const heights = () =>
      screen
        .getByTestId('player-0')
        .findAll((node: any) => node.type === ('View' as never))
        .map((node: any) => StyleSheet.flatten(node.props.style)?.height)
        .filter(Boolean);
    // The card itself comes first, then its rows
    const [before] = heights();
    expect(before).toBeGreaterThan(40);
    tap(0);
    expect(within(screen.getByTestId('player-0')).getByText(/剩/)).toBeTruthy();
    expect(heights()[0]).toBe(before);
  });

  it('should warn before a classic draw, without naming a leader', async () => {
    const pieces = {
      0: piece('King', 'red'),
      20: piece('Rook', 'black'),
      31: piece('Pawn', 'red'),
    };
    await openGame(
      midGame(GAME_MODES.classic, pieces, {
        movesWithoutCapture: 11,
        capturedByFaction: { red: [], black: [piece('Pawn', 'red')] },
      })
    );
    tap(0);
    tap(1);
    expect(screen.getByText('再 10 步沒吃子就和棋')).toBeTruthy();
    expect(screen.queryByText(/領先/)).toBeNull();
    fireEvent.press(screen.getByText('再 10 步和棋'));
    expect(screen.getByText('60 步沒人吃子，算和棋')).toBeTruthy();
    act(() =>
      useGameStore.setState({
        match: { ...useGameStore.getState().match!, movesWithoutCapture: 1 },
      })
    );
    tap(20);
    tap(24);
    waitForResult();
    expect(screen.getByText('和棋')).toBeTruthy();
    expect(screen.getByText('60 步沒人吃子，算和棋')).toBeTruthy();
  });
});

describe('Past games', () => {
  it('should list a finished game and play it back from its own page', async () => {
    useGameStore.setState({ others: ['friend', 'empty'], pastGames: [] });
    const start = {
      ...midGame(GAME_MODES.classic, { 0: piece('Rook', 'red'), 1: piece('Pawn', 'black') }),
      turnCount: 0,
    };
    await openGame(start);
    tap(0);
    tap(1);
    waitForResult();
    // Kept as text, so it has to be found again where it was written
    const [, text] = (AsyncStorage.setItem as jest.Mock).mock.calls
      .filter(([key]) => key.startsWith('@dark-chess:past-game:'))
      .pop();
    (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(text);
    fireEvent.press(screen.getByText('選單'));

    fireEvent.press(screen.getByLabelText('歷史對局'));
    await act(async () => {
      fireEvent.press(screen.getByLabelText(/^紅方贏，經典暗棋・朋友，今天/));
    });
    expect(screen.getByText(/^0／1 步/)).toBeTruthy();
    act(() => jest.advanceTimersByTime(900)); // Plays by itself
    expect(screen.getByText('1／1 步　玩家一俥吃卒')).toBeTruthy();
    tap(1);
    expect(screen.queryByTestId('picked-up')).toBeNull();

    fireEvent.press(screen.getByLabelText('關閉'));
    expect(screen.getByLabelText(/^紅方贏/)).toBeTruthy();
    fireEvent.press(screen.getByLabelText('選單'));
    expect(screen.getByText('暗棋')).toBeTruthy();
  });
});
