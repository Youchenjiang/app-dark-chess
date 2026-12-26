import { Character, TRAIT_NAMES, Trait, traitsOf } from '../../src/bots/character';
import { OPEN_GAMES, findOpenGame } from '../../src/bots/games';
import type { OpenMove, OpenTurn } from '../../src/bots/format';
import { createCharacterPlayer, playGame, seatOf } from '../../src/bots/series';
import { createRandom } from '../games/checkGame';

const TABLES = OPEN_GAMES.flatMap(game =>
  game.playerCounts.map(players => [game.id, players, game] as const)
);

/** Plays some games and counts what a character did in them */
async function watch(
  id: string,
  character: Character,
  count: (move: OpenMove, turn: OpenTurn) => number,
  games = 6
): Promise<number> {
  const game = findOpenGame(id)!;
  const [players] = game.playerCounts;
  let total = 0;
  for (let i = 0; i < games; i++) {
    const random = createRandom(i + 1);
    const player = createCharacterPlayer(character, random);
    await playGame(
      {
        begin: player.begin,
        answer(turn, view) {
          const move = turn.moves[player.answer(turn, view) as number];
          total += count(move, turn);
          return move.id;
        },
      },
      { game, players, level: 'easy', seat: seatOf(i, players), random, thinkingMs: 5 }
    );
  }
  return total;
}

describe('a computer with a character', () => {
  it.each(TABLES)(
    'should play %s with %i by the rules, whatever it is like',
    async (id, n, whole) => {
      const game = { ...whole, mostSteps: 80 }; // Enough to see every kind of move
      const traits = traitsOf(id);
      expect(traits.every(trait => TRAIT_NAMES[trait])).toBe(true);
      const all = (value: number) =>
        Object.fromEntries(traits.map(trait => [trait, value])) as Record<Trait, number>;
      for (const [seat, character] of [{}, all(0), all(10)].entries()) {
        const random = createRandom(seat + 1);
        const player = createCharacterPlayer(character, random);
        const options = { game, players: n, level: 'easy' as const, seat: seat % n, thinkingMs: 5 };
        const report = await playGame(player, { ...options, random });
        expect(report.outcome).not.toBe('foul');
      }
    }
  );

  it('should turn over more pieces the more it likes to', async () => {
    const flips = (curious: number) =>
      watch('three-kingdoms', { curious }, move => (move.flip === undefined ? 0 : 1));
    expect(await flips(10)).toBeGreaterThan(await flips(0));
  });

  it('should turn more stones the greedier it is', async () => {
    const turns = (greed: number) =>
      watch('three-reversi', { greed, care: 5 }, move => move.turns ?? 0);
    expect(await turns(10)).toBeGreaterThan(await turns(0));
  });
});
