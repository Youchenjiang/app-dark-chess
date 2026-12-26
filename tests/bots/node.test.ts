import { OPEN_GAMES, findOpenGame } from '../../src/bots/games';
import { createCommandPlayer } from '../../src/bots/node/commandPlayer';
import { McpServer, TOOLS } from '../../src/bots/node/mcp';
import { playGame } from '../../src/bots/series';
import { createRandom } from '../games/checkGame';

const VERSION_KEY = 'io.modelcontextprotocol/protocolVersion';

function connect() {
  const server = new McpServer(createRandom(3));
  let id = 0;
  const ask = (method: string, params: object = {}): any =>
    server.receive(JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }));
  const call = (name: string, args: object = {}) => {
    const { result } = ask('tools/call', { name, arguments: args });
    return { text: result.content[0].text as string, isError: result.isError === true };
  };
  return { server, ask, call };
}

describe('MCP server', () => {
  it('should greet clients that begin with initialize', () => {
    const { server, ask } = connect();
    const { result } = ask('initialize', { protocolVersion: '2025-06-18', capabilities: {} });
    expect(result).toMatchObject({ protocolVersion: '2025-06-18', capabilities: { tools: {} } });
    expect(ask('initialize', { protocolVersion: '1999' }).result.protocolVersion).toBe(
      '2025-11-25'
    );
    expect(server.receive('{"jsonrpc":"2.0","method":"notifications/initialized"}')).toBeNull();
    expect(ask('ping').result).toEqual({});
    expect(ask('tools/list').result.tools).toEqual(TOOLS);
  });

  it('should greet clients that say everything in each request', () => {
    const { ask } = connect();
    const _meta = { [VERSION_KEY]: '2026-07-28' };
    const { result } = ask('server/discover', { _meta });
    expect(result).toMatchObject({ resultType: 'complete', cacheScope: 'public' });
    expect(result.supportedVersions).toContain('2026-07-28');
    expect(ask('tools/list', { _meta }).result.resultType).toBe('complete');
    const wrong = ask('tools/list', { _meta: { [VERSION_KEY]: '1900-01-01' } });
    expect(wrong.error).toMatchObject({ code: -32022, data: { requested: '1900-01-01' } });
  });

  it('should answer nonsense with an error', () => {
    const { server, ask } = connect();
    expect(server.receive('{')).toMatchObject({ error: { code: -32700 } });
    expect(server.receive('3')).toMatchObject({ error: { code: -32600 } });
    expect(server.receive('{"id":1,"result":{}}')).toBeNull();
    expect(ask('resources/list').error.code).toBe(-32601);
    expect(ask('tools/call', { name: 'cheat' }).error.code).toBe(-32602);
  });

  it('should explain what is wrong and let the game go on', () => {
    const { call } = connect();
    expect(call('look')).toEqual({ text: '還沒有開局，先用 new_game', isError: true });
    expect(call('new_game', { game: 'go' }).isError).toBe(true);
    expect(call('new_game', { game: 'classic', players: 3 }).text).toBe('經典暗棋只能 2 人玩');
    expect(call('new_game', { game: 'classic', seat: 2 }).isError).toBe(true);
    expect(call('new_game', { game: 'classic', level: 'god' }).isError).toBe(true);
    expect(call('new_game', { game: 'classic' }).text).toContain('第 1 桌');
    const before = call('look').text;
    expect(call('play', { move: 99 }).isError).toBe(true);
    expect(call('play').isError).toBe(true);
    expect(call('look').text).toBe(before);
    expect(call('look', { table: 2 }).text).toBe('沒有第 2 桌');
  });

  it('should keep several tables apart', () => {
    const { call } = connect();
    call('new_game', { game: 'three-reversi' });
    call('new_game', { game: 'three-checkers' });
    expect(call('look').text).toContain('跳棋');
    expect(call('look', { table: 1 }).text).toContain('黑白棋');
    for (let i = 0; i < 20; i++) call('new_game', { game: 'three-reversi' });
    expect(call('look', { table: 2 }).isError).toBe(true);
    expect(call('look', { table: 22 }).isError).toBe(false);
  });

  it('should play a whole game', () => {
    const { call } = connect();
    let { text } = call('new_game', { game: 'three-reversi', level: 'easy', seat: 1 });
    for (let i = 0; i < 40 && !text.includes('這一局結束'); i++) {
      const turn = JSON.parse(call('look', { json: true }).text);
      expect(turn.you).toBe(1);
      ({ text } = call('play', { move: turn.moves.length - 1 }));
    }
    expect(text).toMatch(/這一局結束：(你贏了|和棋|\d 號贏了)/);
    expect(call('play', { move: 0 }).text).toBe('這一局已經結束');
  });

  it.each(OPEN_GAMES.map(({ id }) => id))('should show %s in words', game => {
    const { call } = connect();
    const { text } = call('new_game', { game, level: 'easy' });
    expect(text).not.toMatch(/undefined|NaN|\[object/);
    expect(call('play', { move: 0 }).isError).toBe(false);
    expect(call('rules', { game }).text.length).toBeGreaterThan(50);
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
