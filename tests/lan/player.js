/**
 * One phone without its screen: the real stores and the real connections, in a process of its own.
 * Takes a line of JSON for each thing to do and answers with one whenever something changed.
 *
 * LISTEN_PORT and CONNECT_PORT let two of them run on one computer; EDIT changes the source of a
 * file, to act as another version of the app. SEED makes every run play the same games.
 */

const fs = require('fs');
const net = require('net');
const path = require('path');
const ts = require('typescript');

const { LISTEN_PORT, CONNECT_PORT, EDIT, SEED, STORAGE = '{}' } = process.env;
const [editFile, from, to] = EDIT ? JSON.parse(EDIT) : [];

if (SEED) {
  let seed = Number(SEED);
  Math.random = () => {
    seed = (seed * 1664525 + 1013904223) % 2 ** 32;
    return seed / 2 ** 32;
  };
}

const compile = (module, filename) => {
  // Computers answer at once
  let source = fs
    .readFileSync(filename, 'utf8')
    .replace('THINKING_LIMIT_MS = 400', 'THINKING_LIMIT_MS = 3');
  if (editFile && filename.endsWith(path.normalize(editFile))) {
    if (!source.includes(from)) throw new Error(`Nothing to edit in ${filename}`);
    source = source.replace(from, to);
  }
  const { outputText } = ts.transpileModule(source, {
    fileName: filename,
    compilerOptions: {
      module: 'commonjs',
      target: 'es2020',
      esModuleInterop: true,
      jsx: 'react-jsx',
    },
  });
  module._compile(outputText, filename);
};
require.extensions['.ts'] = require.extensions['.tsx'] = compile;
require.extensions['.png'] = require.extensions['.jpg'] = () => {};

const tell = message => process.stdout.write(`${JSON.stringify(message)}\n`);

const storage = new Map(Object.entries(JSON.parse(STORAGE)));
const stubs = {
  '@react-native-async-storage/async-storage': {
    getItem: async key => storage.get(key) ?? null,
    setItem: async (key, value) => {
      storage.set(key, value);
      if (key.includes('ticket')) tell({ ticket: { [key]: value } });
    },
    removeItem: async key => void storage.delete(key),
  },
  'expo-network': { getIpAddressAsync: async () => '127.0.0.1' },
  'react-native-tcp-socket': {
    createServer: listener => {
      const server = net.createServer(listener);
      const listen = server.listen.bind(server);
      server.listen = (options, done) => listen({ ...options, port: Number(LISTEN_PORT) }, done);
      return server;
    },
    createConnection: ({ host }, listener) =>
      net.createConnection({ host, port: Number(CONNECT_PORT) }, listener),
  },
};
/** Boards come along with the games, but nobody looks at them here */
const nothing = new Proxy(function () {}, {
  get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : key === '__esModule' ? true : nothing),
  apply: () => nothing,
  construct: () => nothing,
});
const Module = require('module');
const load = Module._load;
Module._load = (name, ...rest) =>
  stubs[name] ?? (/^(react|expo)/.test(name) ? nothing : load(name, ...rest));

const { executeAction } = require('../../src/core/GameEngine.ts');
const { chooseComputerAction } = require('../../src/core/ComputerPlayer.ts');
const { countPiecesLeft, validateAction } = require('../../src/core/PublicView.ts');
const { findGame } = require('../../src/games/index.ts');
const { useBoardGames } = require('../../src/store/boardGames.ts');
const { findComputerToAct, findPersonToAct } = require('../../src/store/play.ts');
const { isComputer, playsHere } = require('../../src/store/seats.ts');
const { useGameStore } = require('../../src/store/gameStore.ts');
const { isPaused, useOnlineStore } = require('../../src/store/onlineStore.ts');

const game = () => useGameStore.getState();
const online = () => useOnlineStore.getState();
const boardGames = () => useBoardGames.getState();

const listActions = match => {
  const cells = match.board.map((_, index) => index);
  return cells
    .flatMap(fromIndex => [
      { type: 'flip', pieceIndex: fromIndex },
      ...cells.flatMap(toIndex => [
        { type: 'move', fromIndex, toIndex },
        { type: 'capture', fromIndex, toIndex },
      ]),
    ])
    .filter(action => validateAction(match, action).isValid);
};

const play = action => {
  if (action.type === 'flip') game().flipPiece(action.pieceIndex);
  else if (action.type === 'move') game().movePiece(action.fromIndex, action.toIndex);
  else game().capturePiece(action.fromIndex, action.toIndex);
};

/**
 * At random, except that captures come first. Classic games have no limit and two players can
 * chase each other for ever, so later on whoever has more pieces plays to win, and the other one
 * walks into it.
 */
const choose = match => {
  const actions = listActions(match);
  const pick = type => actions.filter(action => action.type === type);
  let choices = actions;
  if ((match.turnCount ?? 0) < 80) {
    if (pick('capture').length > 0) choices = pick('capture');
  } else if (pick('flip').length > 0) {
    choices = pick('flip');
  } else {
    const own = match.playerFactionMap[match.currentPlayerIndex];
    const left = match.factions.map(({ id }) => countPiecesLeft(match, id));
    const isAhead = countPiecesLeft(match, own) === Math.max(...left);
    if (isAhead) return chooseComputerAction(match, 'normal');
    const isGivingAway = action =>
      listActions(executeAction(match, action)).some(({ type }) => type === 'capture');
    const gifts = actions.filter(isGivingAway);
    if (gifts.length > 0) choices = gifts;
  }
  return choices[Math.floor(Math.random() * choices.length)];
};

/** Plays by itself as long as it may, for everybody on this phone, the computers included */
let isEager = false;
let isDue = false;
const playOn = () => {
  if (isDue) return;
  isDue = true;
  setImmediate(() => {
    isDue = false;
    if (!isEager || isPaused(online())) return;
    if (boardGames().apart) playBoardGame();
    else if (game().isApart) playDarkChess();
  });
};
const playDarkChess = () => {
  const { match, seats, isAsking, askHost, playComputerTurn } = game();
  if (match.status === 'ended' || isAsking) return;
  const seat = seats[match.currentPlayerIndex];
  if (playsHere(seat)) play(choose(match));
  else if (isComputer(seat) && !askHost) playComputerTurn();
};
const playBoardGame = () => {
  const { apart, act, playComputerTurn } = boardGames();
  const { gameId, state } = apart.play;
  const { engine } = findGame(gameId);
  if (apart.isAsking || engine.result(state)) return;
  const person = findPersonToAct(findGame(gameId), apart.play);
  if (person !== null) {
    const actions = engine.legalActions(engine.viewFor(state, person), person);
    act(gameId, person, actions[Math.floor(Math.random() * actions.length)]);
  } else if (!apart.askHost && findComputerToAct(findGame(gameId), apart.play) !== null) {
    playComputerTurn(gameId);
  }
};

let isShowDue = false;
const show = () => {
  if (isShowDue) return;
  isShowDue = true;
  setImmediate(showNow);
};
const showNow = () => {
  isShowDue = false;
  const { match, history, seats, isAsking, isApart, pastGames, error } = game();
  const { apart, pastPlays } = boardGames();
  const { open, join, again, letComputerPlay, leave, ...room } = online();
  tell({
    online: room,
    game: { match, seats, isAsking, isApart, error, positions: history.length },
    play: apart && {
      gameId: apart.play.gameId,
      seats: apart.play.seats,
      state: apart.play.state,
      turn: apart.play.steps.length,
      isAsking: apart.isAsking,
      isEnded: findGame(apart.play.gameId).engine.result(apart.play.state) !== null,
    },
    pastGames: pastGames.length + pastPlays.length,
  });
  playOn();
};
useGameStore.subscribe(show);
useBoardGames.subscribe(show);
useOnlineStore.subscribe(show);

const orders = {
  open: ({ gameId, table, variant }) => {
    if (variant) boardGames().setVariant(gameId, variant);
    online().open(gameId, table);
  },
  join: ({ typed }) => online().join(typed),
  play: ({ action }) => play(action),
  playOn: ({ isOn }) => {
    isEager = isOn;
    playOn();
  },
  again: () => online().again(),
  computer: () => online().letComputerPlay(),
  leave: () => online().leave(),
  history: () => tell({ history: boardGames().apart?.play ?? [...game().history, game().match] }),
  stop: () => process.exit(0),
};
require('readline')
  .createInterface({ input: process.stdin })
  .on('line', line => {
    const order = JSON.parse(line);
    orders[order.do](order);
  });
tell({ isReady: true });
