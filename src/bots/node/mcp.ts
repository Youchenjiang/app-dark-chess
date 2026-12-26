/**
 * The games as an MCP server on standard input and output, one line of JSON per message
 *
 * Only what tools need is spoken, in both ways a client may begin: `initialize` (revisions up to
 * 2025-11-25), or everything in each request (2026-07-28). Written by hand because it is this
 * little; there is no package to install.
 */

import type { Level } from '../../games/types';
import { OPEN_GAMES, findOpenGame } from '../games';
import { rulesOf } from '../guide';
import { Foul } from '../referee';
import { RoomSeat } from './room';
import { Seat, Table } from './table';

const MODERN = '2026-07-28';
const LEGACY = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const SERVER = { name: 'tricrown', version: '1.0.0' };
const INSTRUCTIONS =
  '下「三人成棋」的棋。跟電腦下：用 new_game 開一局，再用 play 一步一步走，直到結束。' +
  '跟手機上的人下：請對方在手機開房間，拿到房號後用 join_room。';

const LEVELS: Level[] = ['easy', 'normal', 'hard'];
/** Games that are kept; the oldest goes first */
const MOST_TABLES = 20;

const gameList = OPEN_GAMES.map(
  ({ id, name, playerCounts }) => `${id}（${name}，${playerCounts.join(' 或 ')} 人）`
).join('、');
const GAME = { type: 'string', enum: OPEN_GAMES.map(({ id }) => id), description: gameList };
const BOARD = {
  type: 'string',
  description: `用哪種棋盤，只有這些棋能選，不填就用第一種：${OPEN_GAMES.flatMap(
    ({ name, boards }) =>
      boards ? [`${name} ${boards.map(board => `${board.id}（${board.name}）`).join('、')}`] : []
  ).join('；')}`,
};
const PLAYERS = { type: 'integer', enum: [2, 3], description: '幾個人玩，不填就用最常見的' };
const TABLE = { type: 'integer', description: '第幾桌，不填就是最新開的那一桌' };

export const TOOLS = [
  {
    name: 'new_game',
    description: '開一局新的棋，其他位子由遊戲裡的電腦坐。回傳規則、棋盤和能走的走法。',
    inputSchema: {
      type: 'object',
      properties: {
        game: GAME,
        players: PLAYERS,
        board: BOARD,
        level: {
          type: 'string',
          enum: LEVELS,
          description: '電腦的程度：easy 簡單、normal 普通、hard 困難。不填是 normal',
        },
        seat: { type: 'integer', minimum: 0, maximum: 2, description: '坐幾號位，不填是 0' },
      },
      required: ['game'],
    },
  },
  {
    name: 'look',
    description: '看棋盤、別人剛才走了什麼，以及現在所有能走的走法。',
    inputSchema: {
      type: 'object',
      properties: {
        table: TABLE,
        json: { type: 'boolean', description: 'true 就回傳 JSON，給程式用' },
      },
    },
  },
  {
    name: 'play',
    description: '走一步，接著電腦們會走，再輪到你。回傳新的棋盤和能走的走法。',
    inputSchema: {
      type: 'object',
      properties: {
        move: { type: 'integer', description: '走法的編號，來自上一次列出的走法' },
        layout: { type: 'string', description: '只有軍棋擺棋時用：自己擺的 25 個代號' },
        table: TABLE,
      },
    },
  },
  {
    name: 'join_room',
    description:
      '加入同一個 Wi-Fi 裡手機開的房間，跟手機上的人下棋，下哪一種由手機決定。之後一樣用 play 走棋。房號要由人告訴你。',
    inputSchema: {
      type: 'object',
      properties: {
        room: { type: 'string', description: '手機上顯示的房號，例如 23，或完整位址' },
      },
      required: ['room'],
    },
  },
  {
    name: 'wait',
    description: '在房間裡等別人走棋。別人還在想的時候，可以一直重複用。',
    inputSchema: { type: 'object', properties: { table: TABLE } },
  },
  {
    name: 'play_again',
    description: '在房間裡下完一局後，再下一局。大家都說好才會開始。',
    inputSchema: { type: 'object', properties: { table: TABLE } },
  },
  {
    name: 'leave_room',
    description: '離開房間。還沒下完就離開，那一局可能就不能繼續了。',
    inputSchema: { type: 'object', properties: { table: TABLE } },
  },
  {
    name: 'rules',
    description: '看一種棋的規則。',
    inputSchema: {
      type: 'object',
      properties: { game: GAME, players: PLAYERS, board: BOARD },
      required: ['game'],
    },
  },
];

interface Request {
  id?: unknown;
  method?: unknown;
  params?: Record<string, any>;
}
export type Reply = Record<string, unknown> | null;

export class McpServer {
  private readonly tables: Seat[] = [];
  private closed = 0;

  constructor(
    private readonly random: () => number = Math.random,
    private readonly roomOptions: Parameters<typeof RoomSeat.join>[1] = {}
  ) {}

  /** The answer to a line, or null when it needs none */
  async receive(line: string): Promise<Reply> {
    let request: Request;
    try {
      request = JSON.parse(line);
    } catch {
      return { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } };
    }
    if (typeof request !== 'object' || request === null || typeof request.method !== 'string') {
      const isReply = typeof request === 'object' && request !== null && 'id' in request;
      if (isReply && !('method' in request)) return null;
      return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid request' } };
    }
    const { id, method, params = {} } = request;
    if (id === undefined) return null; // A notification
    const wanted = params._meta?.['io.modelcontextprotocol/protocolVersion'];
    if (wanted !== undefined && wanted !== MODERN) {
      const data = { supported: [MODERN, ...LEGACY], requested: wanted };
      const error = { code: -32022, message: 'Unsupported protocol version', data };
      return { jsonrpc: '2.0', id, error };
    }
    const answer = await this.answer(method, params);
    if (!answer) {
      const error = { code: -32601, message: `Method not found: ${method}` };
      return { jsonrpc: '2.0', id, error };
    }
    if ('error' in answer) return { jsonrpc: '2.0', id, ...answer };
    if (wanted === undefined) return { jsonrpc: '2.0', id, result: answer };
    const _meta = { 'io.modelcontextprotocol/serverInfo': SERVER };
    return { jsonrpc: '2.0', id, result: { resultType: 'complete', ...answer, _meta } };
  }

  private async answer(
    method: string,
    params: Record<string, any>
  ): Promise<Record<string, unknown> | null> {
    const cached = { ttlMs: 3600000, cacheScope: 'public' };
    const capabilities = { tools: {} };
    switch (method) {
      case 'initialize': {
        const asked = params.protocolVersion;
        const protocolVersion = LEGACY.includes(asked) ? asked : LEGACY[0];
        return { protocolVersion, capabilities, serverInfo: SERVER, instructions: INSTRUCTIONS };
      }
      case 'server/discover':
        return {
          supportedVersions: [MODERN, ...LEGACY],
          capabilities,
          instructions: INSTRUCTIONS,
          ...cached,
        };
      case 'ping':
        return {};
      case 'tools/list':
        return { tools: TOOLS, ...cached };
      case 'tools/call': {
        const args = params.arguments ?? {};
        try {
          const text = await this.call(params.name, args);
          if (text === null) {
            return { error: { code: -32602, message: `Unknown tool: ${params.name}` } };
          }
          return { content: [{ type: 'text', text }] };
        } catch (error) {
          if (!(error instanceof Foul)) throw error;
          return { content: [{ type: 'text', text: error.message }], isError: true };
        }
      }
      default:
        return null;
    }
  }

  private async call(name: unknown, args: Record<string, any>): Promise<string | null> {
    switch (name) {
      case 'new_game':
        return this.open(args);
      case 'look': {
        const table = this.find(args.table);
        return args.json === true ? JSON.stringify(table.turn()) : table.look();
      }
      case 'play': {
        const { move, layout } = args;
        return this.find(args.table).play(layout === undefined ? move : { layout });
      }
      case 'join_room': {
        const seat = await RoomSeat.join(String(args.room ?? ''), this.roomOptions);
        const number = this.seat(seat);
        return `第 ${number} 桌\n\n${await seat.wait()}`;
      }
      case 'wait':
        return this.findRoom(args.table).wait();
      case 'play_again':
        return this.findRoom(args.table).again();
      case 'leave_room':
        this.findRoom(args.table).leave();
        return '離開房間了。';
      case 'rules': {
        const { game, players } = readGame(args);
        return rulesOf(game, players);
      }
      default:
        return null;
    }
  }

  private open(args: Record<string, any>): string {
    const { game, players } = readGame(args);
    const { level = 'normal', seat = 0 } = args;
    if (!LEVELS.includes(level)) throw new Foul(`level 只能是 ${LEVELS.join('、')}`);
    if (!Number.isInteger(seat) || seat < 0 || seat >= players) {
      throw new Foul(`seat 只能是 0 到 ${players - 1}`);
    }
    const table = new Table(game, players, level, seat, this.random);
    const number = this.seat(table);
    return `第 ${number} 桌\n\n規則：\n${rulesOf(game, players)}\n\n${table.look()}`;
  }

  /** The number of its table */
  private seat(seat: Seat): number {
    this.tables.push(seat);
    if (this.tables.length > MOST_TABLES) {
      const first = this.tables.shift();
      if (first instanceof RoomSeat) first.leave();
      this.closed++;
    }
    return this.closed + this.tables.length;
  }

  /** Whoever talked to us is gone, so nobody will play on */
  close(): void {
    this.tables.forEach(seat => seat instanceof RoomSeat && seat.leave());
  }

  private findRoom(number: unknown): RoomSeat {
    const seat = this.find(number);
    if (!(seat instanceof RoomSeat)) throw new Foul('這一桌是跟電腦下，不是在房間裡');
    return seat;
  }

  private find(number: unknown): Seat {
    if (this.tables.length === 0) throw new Foul('還沒有開局，先用 new_game 或 join_room');
    if (number === undefined) return this.tables[this.tables.length - 1];
    const table = this.tables[Number(number) - 1 - this.closed];
    if (!table) throw new Foul(`沒有第 ${String(number).slice(0, 10)} 桌`);
    return table;
  }
}

function readGame(args: Record<string, any>) {
  const game = findOpenGame(args.game);
  if (!game) throw new Foul(`沒有這種棋，可以選：${gameList}`);
  const onBoard = findOpenGame(args.game, args.board);
  if (!onBoard) {
    const ids = game.boards?.map(({ id }) => id).join('、');
    throw new Foul(ids ? `${game.name}的 board 只能是 ${ids}` : `${game.name}只有一種棋盤`);
  }
  const { players = game.playerCounts[0] } = args;
  if (!game.playerCounts.includes(players)) {
    throw new Foul(`${game.name}只能 ${game.playerCounts.join(' 或 ')} 人玩`);
  }
  return { game: onBoard, players };
}
