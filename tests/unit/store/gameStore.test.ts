/**
 * Settings, seats, undo against the computer, and saving between launches
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { NO_CHEAT, areAllOut, recordKey, useGameStore } from '../../../src/store/gameStore';
import { Player, isComputer } from '../../../src/store/seats';
import { GAME_MODES } from '../../../src/core/GameModes';
import { createInitialMatch } from '../../../src/core/BoardGenerator';
import { getLegalMoves } from '../../../src/core/GameEngine';

const storage = new Map<string, string>();
const store = () => useGameStore.getState();
const flush = () => new Promise(resolve => setImmediate(resolve));

beforeEach(() => {
  storage.clear();
  (AsyncStorage.getItem as jest.Mock).mockImplementation(async k => storage.get(k) ?? null);
  (AsyncStorage.setItem as jest.Mock).mockImplementation(async (k, v) => void storage.set(k, v));
  (AsyncStorage.removeItem as jest.Mock).mockImplementation(async k => void storage.delete(k));
  useGameStore.setState({
    others: ['easy', 'easy'],
    match: null,
    history: [],
    error: null,
  });
});

/** What a fresh launch starts with */
const relaunch = () =>
  useGameStore.setState({
    others: ['normal', 'normal'],
    teamsUp: false,
    cheats: false,
    cheat: NO_CHEAT,
    sounds: true,
    vibrates: true,
    marksSides: false,
    pace: 'normal',
    introducedModeIds: [],
    match: null,
    seats: [],
    history: [],
  });

it('should seat whoever was picked, and play the classic game with an empty seat', () => {
  store().newMatch();
  expect(store().seats).toEqual(['you', 'easy', 'easy']);
  store().setOther(1, 'empty');
  store().newMatch();
  expect(store().seats).toEqual(['you', 'easy']);
  expect(store().match?.mode.id).toBe('classic');
  store().setOther(0, 'empty'); // Nobody would be left to play with
  expect(store().others).toEqual(['easy', 'empty']);
  store().setOther(0, 'friend');
  store().newMatch();
  expect(store().seats).toEqual(['you', 'friend']);
  store().setOther(1, 'hard');
  store().newMatch();
  expect(store().seats).toEqual(['you', 'friend', 'hard']);
  expect(store().match?.mode.id).toBe('three-kingdoms');
});

it('should let computers team up only against one person in Three Kingdoms', async () => {
  store().newMatch();
  expect(store().matchTeamsUp).toBe(false); // Off unless asked for
  store().setTeamsUp(true);
  expect(store().matchTeamsUp).toBe(false); // The game being played keeps its own setting
  store().newMatch();
  expect(store().matchTeamsUp).toBe(true);
  store().flipPiece(0);
  store().playComputerTurn();
  expect(store().match?.turnCount).toBe(2);
  await flush();

  relaunch();
  useGameStore.setState({ matchTeamsUp: false });
  await store().restore();
  expect(store()).toMatchObject({ teamsUp: true, matchTeamsUp: true });
  store().rematch();
  expect(store().matchTeamsUp).toBe(true);

  store().setOther(1, 'empty');
  store().newMatch();
  expect(store().matchTeamsUp).toBe(false);
  store().setOther(1, 'friend');
  store().newMatch();
  expect(store().matchTeamsUp).toBe(false);
});

describe('Cheat mode', () => {
  const sideOf = (player: number) => store().match?.playerFactionMap[player];

  it('should give the person the side and the place they picked', () => {
    store().setCheat({ ...NO_CHEAT, color: 'black', order: 1 });
    store().newMatch();
    expect(store().matchCheat).toBeNull(); // Picked, but the mode is still normal
    expect(sideOf(0)).toBeNull();

    store().setCheats(true);
    store().newMatch();
    expect(sideOf(0)).toBe('team-c');
    store().playComputerTurn(); // One computer first, then the person
    expect(store().match).toMatchObject({ turnCount: 1, currentPlayerIndex: 0 });

    store().setCheat({ ...NO_CHEAT, color: 'green', order: 2 });
    store().rematch(); // Same game again, whatever the menu says now
    expect(sideOf(0)).toBe('team-c');
    store().newMatch();
    expect(sideOf(0)).toBe('team-a');
    store().playComputerTurn();
    store().playComputerTurn();
    expect(store().match).toMatchObject({ turnCount: 2, currentPlayerIndex: 0 });
  });

  it('should let whoever peeks know what they flip', () => {
    const fresh = createInitialMatch(GAME_MODES.threeKingdoms);
    const find = (id: string, type: string) =>
      fresh.board.find(p => p?.factionId === id && p.type === type)!;
    // Either flip lands next to the black rook: bad for red's own rook, fine for green's king
    const board = new Array(45).fill(null);
    board[0] = { ...find('team-a', 'Pawn'), isRevealed: true };
    board[22] = { ...find('team-c', 'Rook'), isRevealed: true };
    board[21] = find('team-b', 'Rook');
    board[23] = find('team-a', 'King');
    const match = {
      ...fresh,
      board,
      status: 'in-progress' as const,
      playerFactionMap: { 0: 'team-b', 1: 'team-c', 2: 'team-a' },
      currentPlayerIndex: 0,
      currentFactionIndex: 1,
    };
    useGameStore.setState({
      match,
      seats: ['you', 'easy', 'easy'],
      matchCheat: { ...NO_CHEAT, peeks: true },
    });
    store().suggest();
    expect(store().suggestion).toEqual({ type: 'flip', pieceIndex: 23 });

    // The computers use their own switch
    const flips = (computerPeeks: boolean) => {
      const chosen = new Set<number>();
      for (let i = 0; i < 40; i++) {
        useGameStore.setState({
          match: {
            ...match,
            playerFactionMap: { 0: 'team-a', 1: 'team-b', 2: 'team-c' },
            currentPlayerIndex: 1,
          },
          matchCheat: { ...NO_CHEAT, peeks: true, computerPeeks },
          history: [],
        });
        store().playComputerTurn();
        chosen.add(store().match!.lastAction!.toIndex);
      }
      return [...chosen].sort();
    };
    expect(flips(true)).toEqual([23]);
    expect(flips(false)).toEqual([21, 23]);
  });

  it('should fit what was picked to a mode with fewer sides and players', () => {
    store().setCheats(true);
    store().setCheat({ ...NO_CHEAT, color: 'green', order: 2 });
    store().setOther(1, 'empty');
    store().newMatch();
    expect(store().matchCheat).toEqual({ ...NO_CHEAT, order: 1 });
    expect(store().match?.currentPlayerIndex).toBe(1);
    store().setOther(0, 'friend');
    store().newMatch();
    expect(store().matchCheat).toBeNull();
  });

  it('should come back after a relaunch and stay off the record', async () => {
    store().setCheats(true);
    store().setCheat({ ...NO_CHEAT, color: 'red', order: 0 });
    store().newMatch();
    store().flipPiece(0);
    await flush();
    relaunch();
    useGameStore.setState({ matchCheat: null, records: {} });
    await store().restore();
    expect(store()).toMatchObject({
      cheats: true,
      cheat: { ...NO_CHEAT, color: 'red' },
      matchCheat: { ...NO_CHEAT, color: 'red' },
    });

    const match = store().match!;
    const rook = match.board.find(p => p?.type === 'Rook' && p.factionId === 'team-b')!;
    const king = match.board.find(p => p?.type === 'King')!;
    const board = new Array(45).fill(null);
    board[0] = { ...rook, isRevealed: true };
    board[1] = { ...king, isRevealed: true };
    useGameStore.setState({
      match: {
        ...match,
        board,
        activeFactions: ['team-a', 'team-b'],
        currentPlayerIndex: 0,
        currentFactionIndex: 1,
      },
    });
    store().capturePiece(0, 1);
    expect(store().match?.winner).toBe('team-b');
    expect(store().records).toEqual({});
  });
});

it('should only play the computer on its own turn', () => {
  store().playComputerTurn();
  store().newMatch();
  const before = store().match;
  store().playComputerTurn();
  expect(store().match).toBe(before);

  store().flipPiece(0);
  store().playComputerTurn();
  expect(store().match?.turnCount).toBe(2);
  expect(store().error).toBeNull();
});

it('should undo back to the person, past every computer turn', () => {
  store().newMatch();
  let undone = false;
  // Play on until the person can move instead of flip, then take that move back
  for (let turn = 0; turn < 400 && !undone; turn++) {
    const { match, seats } = store();
    if (match!.status === 'ended') {
      store().newMatch();
    } else if (isComputer(seats[match!.currentPlayerIndex])) {
      store().playComputerTurn();
    } else {
      const { moves, flips } = getLegalMoves(match!);
      if (moves.length === 0) {
        store().flipPiece(flips[0]);
        store().undo();
        expect(store().match?.lastAction?.type).toBe('flip'); // A flip stays
        continue;
      }
      store().movePiece(moves[0].fromIndex, moves[0].toIndex);
      if (store().match!.status === 'ended') continue;
      store().playComputerTurn();
      if (store().match!.status === 'ended') continue;
      store().undo();
      expect(store().match).toBe(match);
      undone = true;
    }
  }
  expect(undone).toBe(true);
});

it('should bring back settings and the unfinished game after a relaunch', async () => {
  store().setOther(0, 'hard');
  store().setOther(1, 'empty');
  store().setVibrates(false);
  expect(store().marksSides).toBe(false);
  store().setMarksSides(true);
  store().markIntroduced('classic');
  store().newMatch();
  store().flipPiece(3);
  const played = store().match!;
  await flush();

  relaunch();
  await store().restore();
  expect(store().others).toEqual(['hard', 'empty']);
  expect(store().vibrates).toBe(false);
  expect(store().marksSides).toBe(true);
  expect(store().introducedModeIds).toEqual(['classic']);
  expect(store().seats).toEqual(['you', 'hard']);
  expect(store().match).toEqual(played);
  expect(store().history).toHaveLength(1);
  expect(store().history[0].turnCount ?? 0).toBe(0);

  // The restored match really plays
  store().playComputerTurn();
  expect(store().error).toBeNull();
  expect(store().match?.turnCount).toBe(2);
});

it('should give a classic game begun without a limit one from now on', async () => {
  store().setOther(0, 'friend');
  store().setOther(1, 'empty');
  store().newMatch();
  useGameStore.setState({ match: { ...store().match!, movesWithoutCapture: null } });
  store().flipPiece(0);
  store().flipPiece(1);
  expect(store().match!.movesWithoutCapture).toBeNull();
  await flush();
  relaunch();
  await store().restore();
  expect(store().match!.movesWithoutCapture).toBe(60);
  expect(store().history.map(match => match.movesWithoutCapture)).toEqual([60, 60]);
});

it('should bring back a whole game, move by move', async () => {
  store().setOther(0, 'friend');
  store().setOther(1, 'friend');
  store().newMatch();
  for (let turn = 0; turn < 25; turn++) {
    const { flips, moves, captures } = getLegalMoves(store().match!);
    if (captures[0]) store().capturePiece(captures[0].fromIndex, captures[0].toIndex);
    else if (moves[0] && turn % 2) store().movePiece(moves[0].fromIndex, moves[0].toIndex);
    else store().flipPiece(flips[0]);
  }
  const { match, history } = store();
  await flush();
  relaunch();
  await store().restore();
  expect(store().match).toEqual(match);
  expect(store().history).toEqual(history);
});

it('should start clean when the saved data is damaged or from another version', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  storage.set('@dark-chess:saved-game', '{not json');
  await store().restore();
  expect(store().match).toBeNull();
  expect(warn).toHaveBeenCalled();

  // An action that is not legal: nothing half-restored
  store().newMatch();
  await flush();
  const text = storage.get('@dark-chess:saved-game')!;
  useGameStore.setState({ match: null });
  storage.set(
    '@dark-chess:saved-game',
    text.replace('"actions":[]', '"actions":[{"type":"flip","pieceIndex":2}]')
  );
  await store().restore();
  expect(store().match).toBeNull();

  storage.set('@dark-chess:saved-game', JSON.stringify({ version: 0, modeId: 'classic' }));
  storage.set('@dark-chess:settings', JSON.stringify({ modeId: 'gone', level: 'gone' }));
  await store().restore();
  expect(store().match).toBeNull();
  expect(store().others).toEqual(['normal', 'normal']);
  warn.mockRestore();
});

it('should keep playing when the phone cannot save', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  (AsyncStorage.setItem as jest.Mock).mockRejectedValue(new Error('full'));
  store().newMatch();
  store().flipPiece(0);
  await flush();
  expect(store().match?.turnCount).toBe(1);
  expect(warn).toHaveBeenCalled();
  warn.mockRestore();
});

it('should forget the saved game once it has ended', async () => {
  store().newMatch();
  await flush();
  expect(storage.has('@dark-chess:saved-game')).toBe(true);
  const match = store().match!;
  const board = new Array(45).fill(null);
  const [king, rook] = ['team-a', 'team-b'].map(
    id => match.board.find(p => p?.factionId === id && ['King', 'Rook'].includes(p.type))!
  );
  board[0] = { ...king, isRevealed: true };
  board[1] = { ...rook, isRevealed: true };
  useGameStore.setState({
    match: {
      ...match,
      board,
      status: 'in-progress',
      activeFactions: ['team-a', 'team-b'],
      playerFactionMap: { 0: 'team-a', 1: 'team-b', 2: 'team-c' },
    },
  });
  store().capturePiece(0, 1);
  await flush();
  expect(store().match?.winner).toBe('team-a');
  expect(storage.has('@dark-chess:saved-game')).toBe(false);

  // The win is on the record, and still there after a relaunch
  const won = { 'three-kingdoms:easy': { wins: 1, losses: 0, draws: 0 } };
  expect(store().records).toEqual(won);
  useGameStore.setState({ records: {} });
  await store().restore();
  expect(store().records).toEqual(won);
});

it('should count losses and draws, but no games between people', () => {
  const rookTakesLast = (seats: Player[], drawIn: number) => {
    const fresh = createInitialMatch(GAME_MODES.threeKingdoms);
    const board = new Array(45).fill(null);
    const find = (id: string, type: string) =>
      fresh.board.find(p => p?.factionId === id && p.type === type)!;
    board[0] = { ...find('team-b', 'Rook'), isRevealed: true };
    board[1] = { ...find('team-a', 'King'), isRevealed: true };
    useGameStore.setState({
      seats,
      history: [],
      match: {
        ...fresh,
        board,
        status: 'in-progress',
        activeFactions: ['team-a', 'team-b'],
        playerFactionMap: { 0: 'team-a', 1: 'team-b', 2: 'team-c' },
        currentPlayerIndex: 1,
        currentFactionIndex: 1,
        movesWithoutCapture: drawIn,
      },
    });
  };
  const against: Player[] = ['you', 'hard', 'hard'];
  useGameStore.setState({ records: {} });

  rookTakesLast(against, 30);
  store().capturePiece(0, 1);
  rookTakesLast(against, 1);
  store().movePiece(0, 5);
  rookTakesLast(['you', 'friend', 'friend'], 30);
  store().capturePiece(0, 1);

  expect(store().records).toEqual({ 'three-kingdoms:hard': { wins: 0, losses: 1, draws: 1 } });

  // Still playing when captures are counted, but another side has more
  rookTakesLast(against, 1);
  const { capturedByFaction, board } = store().match!;
  useGameStore.setState({
    match: {
      ...store().match!,
      capturedByFaction: { ...capturedByFaction, 'team-b': [board[1]!] },
    },
  });
  store().movePiece(0, 5);
  expect(store().match?.winner).toBe('team-b');
  expect(store().records['three-kingdoms:hard']).toEqual({ wins: 0, losses: 2, draws: 1 });
  useGameStore.setState({
    records: { 'three-kingdoms:hard': { wins: 0, losses: 1, draws: 1 } },
  });

  // Games against a team are kept apart
  rookTakesLast(against, 30);
  useGameStore.setState({ matchTeamsUp: true });
  store().capturePiece(0, 1);
  expect(store().records['three-kingdoms:hard:team']).toEqual({ wins: 0, losses: 1, draws: 0 });
  useGameStore.setState({ matchTeamsUp: false });

  // Out earlier: the loss was counted then, so the others' draw adds nothing
  rookTakesLast(against, 1);
  useGameStore.setState({
    match: {
      ...store().match!,
      activeFactions: ['team-b', 'team-c'],
      currentFactionIndex: 0,
    },
  });
  store().movePiece(0, 5);
  expect(store().records['three-kingdoms:hard']).toEqual({ wins: 0, losses: 1, draws: 1 });

  // Knocked out while two computers play on: counted at once, and cannot be undone
  rookTakesLast(against, 30);
  useGameStore.setState({
    match: {
      ...store().match!,
      activeFactions: ['team-a', 'team-b', 'team-c'],
      board: store().match!.board.map((p, index) =>
        index === 44 ? { ...store().match!.board[0]!, id: 'black', factionId: 'team-c' } : p
      ),
    },
  });
  store().capturePiece(0, 1);
  const { match } = store();
  expect(match?.status).toBe('in-progress');
  expect(store().records['three-kingdoms:hard']).toEqual({ wins: 0, losses: 2, draws: 1 });
  store().undo();
  expect(store().match).toBe(match);
});

describe('A friend and a computer', () => {
  const setUp = (activeFactions: string[]) => {
    const fresh = createInitialMatch(GAME_MODES.threeKingdoms);
    const board = new Array(45).fill(null);
    const find = (id: string, type: string) =>
      fresh.board.find(p => p?.factionId === id && p.type === type)!;
    board[0] = { ...find('team-c', 'Rook'), isRevealed: true };
    board[1] = { ...find('team-b', 'Rook'), isRevealed: true };
    if (activeFactions.includes('team-a'))
      board[44] = { ...find('team-a', 'King'), isRevealed: true };
    useGameStore.setState({
      seats: ['you', 'friend', 'hard'],
      history: [],
      records: {},
      pastGames: [],
      matchTeamsUp: false,
      matchCheat: null,
      match: {
        ...fresh,
        board,
        status: 'in-progress',
        activeFactions,
        playerFactionMap: { 0: 'team-a', 1: 'team-b', 2: 'team-c' },
        currentPlayerIndex: 2,
        currentFactionIndex: activeFactions.indexOf('team-c'),
      },
    });
  };

  it('should be lost only when both people are out, and never count', () => {
    setUp(['team-a', 'team-b', 'team-c']);
    expect(areAllOut(store())).toBe(false);
    store().capturePiece(0, 1);
    expect(store().match?.status).toBe('in-progress');
    expect(areAllOut(store())).toBe(false); // One of them plays on

    setUp(['team-b', 'team-c']);
    store().capturePiece(0, 1);
    expect(store().match?.winner).toBe('team-c');
    expect(areAllOut(store())).toBe(true);
    expect(store().records).toEqual({});
    expect(store().pastGames[0]).toMatchObject({
      seats: ['you', 'friend', 'hard'],
      ownColor: null,
      winnerColor: 'black',
    });
  });

  it('should come back after a relaunch with everyone in their seat', async () => {
    store().setOther(0, 'friend');
    store().setOther(1, 'hard');
    store().newMatch();
    store().flipPiece(0);
    await flush();
    relaunch();
    await store().restore();
    expect(store().others).toEqual(['friend', 'hard']);
    expect(store().seats).toEqual(['you', 'friend', 'hard']);
    expect(store().match?.currentPlayerIndex).toBe(1);
  });
});

it('should keep a record for each mix of levels', () => {
  expect(recordKey('three-kingdoms', ['you', 'hard', 'hard'])).toBe('three-kingdoms:hard');
  expect(recordKey('three-kingdoms', ['hard', 'easy'], true)).toBe('three-kingdoms:easy+hard:team');
  expect(recordKey('classic', ['normal', 'empty'])).toBe('classic:normal');
});

describe('Saved by an older version', () => {
  it.each([
    [{ modeId: 'three-kingdoms', opponent: 'computer', level: 'hard' }, ['hard', 'hard']],
    [{ modeId: 'classic', opponent: 'computer', level: 'easy' }, ['easy', 'empty']],
    [{ modeId: 'three-kingdoms', opponent: 'people', level: 'easy' }, ['friend', 'friend']],
    [{ modeId: 'classic', opponent: 'people', level: 'easy' }, ['friend', 'empty']],
    [{ others: ['empty', 'empty'] }, ['normal', 'normal']],
    [{ others: ['you', 'robot'] }, ['normal', 'normal']],
  ])('should read the choices %j', async (saved, others) => {
    storage.set('@dark-chess:settings', JSON.stringify(saved));
    await store().restore();
    expect(store().others).toEqual(others);
  });

  it.each([
    [
      ['human', 'computer', 'computer'],
      ['you', 'hard', 'hard'],
    ],
    [
      ['human', 'human', 'human'],
      ['you', 'friend', 'friend'],
    ],
  ])('should go on with a game between %j', async (seats, expected) => {
    store().newMatch();
    store().flipPiece(0);
    await flush();
    const saved = JSON.parse(storage.get('@dark-chess:saved-game')!);
    storage.set('@dark-chess:saved-game', JSON.stringify({ ...saved, seats, matchLevel: 'hard' }));
    relaunch();
    await store().restore();
    expect(store().seats).toEqual(expected);
    expect(store().match?.turnCount).toBe(1);
  });
});
