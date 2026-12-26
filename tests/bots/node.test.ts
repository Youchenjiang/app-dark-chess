import { OPEN_GAMES, findOpenGame } from '../../src/bots/games';
import { createCommandPlayer } from '../../src/bots/node/commandPlayer';
import { McpServer, TOOLS } from '../../src/bots/node/mcp';
import { playGame } from '../../src/bots/series';
import { createRandom } from '../games/checkGame';

const VERSION_KEY = 'io.modelcontextprotocol/protocolVersion';

function connect() {
  const server = new McpServer(createRandom(3));
  let id = 0;
  const ask = (method: string, params: object = {}): Promise<any> =>
    server.receive(JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }));
  const call = async (name: string, args: object = {}) => {
    const { result } = await ask('tools/call', { name, arguments: args });
    return { text: result.content[0].text as string, isError: result.isError === true };
  };
  return { server, ask, call };
}

describe('MCP server', () => {
  it('should greet clients that begin with initialize', async () => {
    const { server, ask } = connect();
    const { result } = await ask('initialize', { protocolVersion: '2025-06-18', capabilities: {} });
    expect(result).toMatchObject({ protocolVersion: '2025-06-18', capabilities: { tools: {} } });
    expect((await ask('initialize', { protocolVersion: '1999' })).result.protocolVersion).toBe(
      '2025-11-25'
    );
    expect(
      await server.receive('{"jsonrpc":"2.0","method":"notifications/initialized"}')
    ).toBeNull();
    expect((await ask('ping')).result).toEqual({});
    expect((await ask('tools/list')).result.tools).toEqual(TOOLS);
  });

  it('should greet clients that say everything in each request', async () => {
    const { ask } = connect();
    const _meta = { [VERSION_KEY]: '2026-07-28' };
    const { result } = await ask('server/discover', { _meta });
    expect(result).toMatchObject({ resultType: 'complete', cacheScope: 'public' });
    expect(result.supportedVersions).toContain('2026-07-28');
    expect((await ask('tools/list', { _meta })).result.resultType).toBe('complete');
    const wrong = await ask('tools/list', { _meta: { [VERSION_KEY]: '1900-01-01' } });
    expect(wrong.error).toMatchObject({ code: -32022, data: { requested: '1900-01-01' } });
  });

  it('should answer nonsense with an error', async () => {
    const { server, ask } = connect();
    expect(await server.receive('{')).toMatchObject({ error: { code: -32700 } });
    expect(await server.receive('3')).toMatchObject({ error: { code: -32600 } });
    expect(await server.receive('{"id":1,"result":{}}')).toBeNull();
    expect((await ask('resources/list')).error.code).toBe(-32601);
    expect((await ask('tools/call', { name: 'cheat' })).error.code).toBe(-32602);
  });

  it('should explain what is wrong and let the game go on', async () => {
    const { call } = connect();
    expect(await call('look')).toEqual({
      text: '還沒有開局，先用 new_game 或 join_room',
      isError: true,
    });
    expect((await call('new_game', { game: 'go' })).isError).toBe(true);
    expect((await call('new_game', { game: 'classic', players: 3 })).text).toBe(
      '經典暗棋只能 2 人玩'
    );
    expect((await call('new_game', { game: 'classic', seat: 2 })).isError).toBe(true);
    expect((await call('new_game', { game: 'classic', level: 'god' })).isError).toBe(true);
    expect((await call('new_game', { game: 'classic' })).text).toContain('第 1 桌');
    const before = (await call('look')).text;
    expect((await call('play', { move: 99 })).isError).toBe(true);
    expect((await call('play')).isError).toBe(true);
    expect((await call('look')).text).toBe(before);
    expect((await call('look', { table: 2 })).text).toBe('沒有第 2 桌');
  });

  it('should keep several tables apart', async () => {
    const { call } = connect();
    await call('new_game', { game: 'three-reversi' });
    await call('new_game', { game: 'three-checkers' });
    expect((await call('look')).text).toContain('跳棋');
    expect((await call('look', { table: 1 })).text).toContain('黑白棋');
    for (let i = 0; i < 20; i++) await call('new_game', { game: 'three-reversi' });
    expect((await call('look', { table: 2 })).isError).toBe(true);
    expect((await call('look', { table: 22 })).isError).toBe(false);
  });

  it('should offer the boards of a game that has several', async () => {
    const { call } = connect();
    const cellsOn = async (args: object) => {
      await call('new_game', { game: 'three-checkers', ...args });
      return JSON.parse((await call('look', { json: true })).text).cells.length;
    };
    expect(await cellsOn({})).toBe(73);
    expect(await cellsOn({ board: 'large' })).toBe(181);
    expect((await call('new_game', { game: 'three-checkers', board: 'huge' })).text).toContain(
      'six'
    );
    expect((await call('new_game', { game: 'da-ma', board: 'six' })).isError).toBe(true);
    const { text } = await call('rules', { game: 'three-checkers', board: 'six' });
    expect(text).toContain('每人 6 顆');
  });

  it('should play a whole game', async () => {
    const { call } = connect();
    let { text } = await call('new_game', { game: 'three-reversi', level: 'easy', seat: 1 });
    for (let i = 0; i < 40 && !text.includes('這一局結束'); i++) {
      const turn = JSON.parse((await call('look', { json: true })).text);
      expect(turn.you).toBe(1);
      ({ text } = await call('play', { move: turn.moves.length - 1 }));
    }
    expect(text).toMatch(/這一局結束：(你贏了|和棋|\d 號贏了)/);
    expect((await call('play', { move: 0 })).text).toBe('這一局已經結束');
  });

  it.each(OPEN_GAMES.map(({ id }) => id))('should show %s in words', async game => {
    const { call } = connect();
    const { text } = await call('new_game', { game, level: 'easy' });
    expect(text).not.toMatch(/undefined|NaN|\[object/);
    expect((await call('play', { move: 0 })).isError).toBe(false);
    expect((await call('rules', { game })).text.length).toBeGreaterThan(50);
  });
});

describe('a program in another language', () => {
  const game = findOpenGame('three-reversi')!;
  const play = async (script: string, limitMs = 5000) => {
    const player = createCommandPlayer(process.execPath, ['-e', script], limitMs);
    const options = { game, players: 3, level: 'easy' as const, seat: 0, thinkingMs: 5 };
    const report = await playGame(player, { ...options, random: createRandom(1) });
    player.end(report);
    player.close();
    return report;
  };
  const reader = (answer: string) =>
    `require('readline').createInterface({ input: process.stdin }).on('line', line => {
      const said = JSON.parse(line); if (said.type === 'turn') { ${answer} } });`;

  it('should play over lines of JSON', async () => {
    const report = await play(reader('console.log(said.moves.length - 1)'));
    expect(report.outcome).not.toBe('foul');
    expect(report.steps).toBeGreaterThan(50);
  });

  it('should lose a game when it is silent, talks nonsense or stops', async () => {
    expect((await play(reader(''), 700)).reason).toBe('想太久，超過 0.7 秒');
    expect((await play(reader("console.log('a1')"))).reason).toContain('看不懂這一行');
    expect((await play('process.exit(0)')).reason).toContain('程式沒開起來');
  });
});
