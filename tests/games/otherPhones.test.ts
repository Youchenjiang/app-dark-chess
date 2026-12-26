/**
 * Whole games in which one player is on another phone and knows only what `showPlayTo` tells:
 * enough to play and to show everything on the screen, and nothing that is hidden
 */

import { BOARD_GAMES } from '../../src/games';
import { useBoardGames } from '../../src/store/boardGames';
import { findRecent, playToText, showPlayTo, textToPlay } from '../../src/store/play';
import type { Player } from '../../src/store/seats';
import { createRandom } from './checkGame';

const GUEST = 1;
const cases = BOARD_GAMES.flatMap(game =>
  game.playerCounts.map((count): [string, typeof game, number] => [
    `${game.id}, ${count}`,
    game,
    count,
  ])
);

it.each(cases)('should play %s to its end', (_, game, count) => {
  const { engine } = game;
  const seats: Player[] = ['you', 'guest', 'easy'];
  const store = () => useBoardGames.getState();
  const now = () => store().apart!.play;
  const random = createRandom(7);
  jest.spyOn(Math, 'random').mockImplementation(random);
  store().startApart(game.id, seats.slice(0, count));

  let actions = 0;
  while (!engine.result(now().state)) {
    const player = engine.playersToAct(now().state)[0];
    if (player === GUEST) {
      const sent = showPlayTo(game, now(), GUEST);
      const seen = actions % 25 === 0 ? textToPlay(game, playToText(game, sent), sent.id)! : sent;
      expect(seen).toEqual(sent);
      const action = game.chooseAction(seen.state, GUEST, 'easy', {
        random,
        isPastDeadline: () => false,
        recent: seen.steps.slice(-6).map(({ before }) => before),
      });
      expect(store().playFor(GUEST, action, seen.steps.length)).toBe(true);
      if (engine.result(now().state)) break;

      // Everything the screen asks for can be told from a view
      expect(engine.playersToAct(seen.state)).toEqual(engine.playersToAct(sent.state));
      const recent = findRecent(game, { ...seen, seats: ['guest', 'you', 'guest'] });
      recent.forEach(step => {
        expect(step.action).not.toBeNull();
        expect(game.describeAction(step.before, step.player, step.action).text).toBeTruthy();
      });
      seen.seats.forEach((__, i) => {
        expect(engine.isOut(seen.state, i)).toBe(engine.isOut(sent.state, i));
        expect(game.describePlayer(seen.state, i).text).toBeTruthy();
      });
      // A view of a view shows no more, so nothing hidden is left in it
      expect(engine.viewFor(seen.state, GUEST)).toEqual(seen.state);
    } else {
      store().act(
        game.id,
        player,
        game.chooseAction(engine.viewFor(now().state, player), player, 'easy', {
          random,
          isPastDeadline: () => false,
          recent: [],
        })
      );
    }
    actions++;
    expect(actions).toBeLessThan(3000);
  }
  store().endApart();
  jest.restoreAllMocks();
});
