/**
 * Command line of the program for computers:
 *
 *   node tricrown.mjs                                   an MCP server
 *   node tricrown.mjs match [options] -- python3 me.py  many games against the app's computers
 */

import { createInterface } from 'readline';
import type { Level } from '../../games/types';
import { OPEN_GAMES, findOpenGame } from '../games';
import { guideFor } from '../guide';
import { playGame, seatOf } from '../series';
import { createCommandPlayer } from './commandPlayer';
import { McpServer } from './mcp';
import { RoomSeat } from './room';

const LEVELS: Level[] = ['easy', 'normal', 'hard'];
const print = (text: string) => process.stdout.write(`${text}\n`);
const BOARDS = OPEN_GAMES.flatMap(({ name, boards }) =>
  boards
    ? [`      --board    ${name}的棋盤：${boards.map(b => `${b.id}（${b.name}）`).join('、')}`]
    : []
).join('\n');
const HELP = `用法：
  node tricrown.mjs
      開 MCP 伺服器，讓 AI 來下棋
  node tricrown.mjs match [選項] -- 你的程式
      例如 node tricrown.mjs match --game three-reversi --games 30 -- python3 me.py
      --game     ${OPEN_GAMES.map(({ id }) => id).join('、')}（不填是第一個）
      --players  2 或 3
${BOARDS}
      --level    easy、normal、hard（不填就三種都打）
      --games    每種程度打幾局（不填是 30）
      --limit    每步最多幾秒（不填是 10）
  node tricrown.mjs join 房號 -- 你的程式
      加入手機開的房間，讓你的程式跟手機上的人下棋，下哪一種由手機決定
  node tricrown.mjs guide [--game …] [--players …] [--board …]
      印出規則和資料格式`;

function serve(): void {
  const server = new McpServer();
  const lines = createInterface({ input: process.stdin });
  lines.on('line', async line => {
    if (line.trim() === '') return;
    const reply = await server.receive(line);
    if (reply) print(JSON.stringify(reply));
  });
  lines.on('close', () => server.close());
}

function readOptions(words: string[]): Record<string, string> {
  const options: Record<string, string> = {};
  for (let i = 0; i < words.length; i += 2) {
    if (!words[i].startsWith('--') || words[i + 1] === undefined) throw new Error(HELP);
    options[words[i].slice(2)] = words[i + 1];
  }
  return options;
}

function readTable(options: Record<string, string>) {
  const game = findOpenGame(options.game ?? OPEN_GAMES[0].id, options.board);
  const players = Number(options.players ?? game?.playerCounts[0]);
  if (!game?.playerCounts.includes(players)) throw new Error(HELP);
  return { game, players };
}

async function match(words: string[]): Promise<void> {
  const split = words.indexOf('--');
  const [command, ...args] = split < 0 ? [] : words.slice(split + 1);
  if (!command) throw new Error(HELP);
  const options = readOptions(words.slice(0, split));
  const { game, players } = readTable(options);
  const games = Number(options.games ?? 30);
  const limitMs = Number(options.limit ?? 10) * 1000;
  const levels = options.level ? LEVELS.filter(level => level === options.level) : LEVELS;
  if (!(games > 0) || !(limitMs > 0) || levels.length === 0) throw new Error(HELP);

  const player = createCommandPlayer(command, args, limitMs);
  print(`${game.name}，${players} 人，每種程度 ${games} 局`);
  for (const level of levels) {
    const count = { win: 0, draw: 0, loss: 0, foul: 0 };
    for (let i = 0; i < games && count.foul < 3; i++) {
      const seat = seatOf(i, players);
      const report = await playGame(player, { game, players, level, seat, random: Math.random });
      player.end(report);
      count[report.outcome]++;
      if (report.outcome === 'foul') print(`  第 ${i + 1} 局：${report.reason}`);
    }
    const { win, draw, loss, foul } = count;
    const played = win + draw + loss + foul;
    const share = Math.round((win / played) * 100);
    print(`${level}：${played} 局贏 ${win}、和 ${draw}、輸 ${loss + foul}（${share}%）`);
    if (foul >= 3) break;
  }
  player.close();
}

/** A program of one's own against the people in a room */
async function join(words: string[]): Promise<void> {
  const split = words.indexOf('--');
  const [typed] = words;
  const [command, ...args] = split < 0 ? [] : words.slice(split + 1);
  if (split !== 1 || !command) throw new Error(HELP);
  const seat = await RoomSeat.join(typed);
  const player = createCommandPlayer(command, args, 60000);
  const leave = () => {
    player.close();
    seat.leave();
  };
  process.on('SIGINT', leave);
  print('進房間了，按 Ctrl+C 離開');
  try {
    let isBegun = false;
    while (seat.problem === null) {
      await seat.wait();
      if (seat.isOurTurn) {
        const turn = seat.turn();
        if (!isBegun) player.begin?.(seat.game, seat.players, turn.you);
        isBegun = true;
        const answer = await player.answer(turn, null);
        // The connection may have been lost meanwhile; then it is asked again
        if (seat.isOurTurn) await seat.play(answer);
      } else if (seat.isOver) {
        const { result, you } = seat.turn();
        const { winner, reason } = result!;
        const outcome = winner === null ? 'draw' : winner === you ? 'win' : 'loss';
        player.end({ seat: you, outcome, winner, reason, steps: seat.turn().step });
        print({ win: '程式贏了', draw: '和棋', loss: '程式輸了' }[outcome]);
        isBegun = false;
        while (seat.isOver && seat.problem === null) await seat.again();
      }
    }
    print(seat.problem);
  } finally {
    leave();
  }
}

async function main([command, ...words]: string[]): Promise<void> {
  if (command === undefined || command === 'mcp') return serve();
  if (command === 'match') return match(words);
  if (command === 'join') return join(words);
  if (command !== 'guide') throw new Error(HELP);
  const { game, players } = readTable(readOptions(words));
  print(guideFor(game, players));
}

main(process.argv.slice(2)).catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
