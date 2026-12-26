/**
 * Checks that every game must pass with three players, on three phones and on fewer: whole games,
 * lost connections, phones that never come back, and nothing sent that somebody hides. A game
 * has a file of its own, so that they run side by side.
 */

import { findGame } from '../../src/games';
import type { Match } from '../../src/core/types';
import { Play, showPlayTo, textToPlay } from '../../src/store/play';
import {
  Phone,
  checkNothingLeaked,
  hangUp,
  hasEnded,
  isAt,
  letPlay,
  seen,
  startGame,
  startWithThree,
  until,
} from './phones';

const isDarkChess = (gameId: string) => gameId === 'dark-chess';
const HERE = 'here,here,here';

/** Phones that show the same course of the same game, each from its own place */
async function expectSameGame(host: Phone, guests: Phone[], gameId: string) {
  for (const guest of guests) {
    if (isDarkChess(gameId)) {
      const [real, shown] = [await host.everything(), await guest.everything()];
      expect(shown.map(seen)).toEqual(real.map(seen));
    } else {
      const [real, shown] = [await host.everything<Play>(), await guest.everything<Play>()];
      expect(shown.steps.map(({ player }) => player)).toEqual(real.steps.map(s => s.player));
      if (hasEnded(host)) expect([shown.state, shown.steps]).toEqual([real.state, real.steps]);
    }
  }
}

/** Look for secrets in everything that went to one guest before the end of the only game */
async function expectNoSecrets(heard: string, host: Phone, guest: Phone, gameId: string) {
  if (isDarkChess(gameId)) {
    checkNothingLeaked(heard, [await host.everything<Match[]>()]);
    return;
  }
  const real = await host.everything<Play>();
  const state = real.state as any;
  const own = guest.seats.indexOf('you');
  // Once it is decided, everything is shown
  const texts: string[] = heard
    .split('\n')
    .filter(line => line.includes('"t":"data"'))
    .map(line => JSON.parse(line).data)
    .filter(({ turn }) => turn < real.steps.length)
    .map(({ text }) => text);
  expect(texts.length).toBeGreaterThan(5);
  // Showing it to them once more takes nothing away, so nothing was too much
  const game = findGame(gameId)!;
  texts.forEach(text => {
    const sent = textToPlay(game, text, 0)!;
    expect(showPlayTo(game, sent, own)).toEqual(sent);
  });
  if (gameId === 'three-luzhanqi') {
    const secrets: string[] = state.armies.filter((_: string, side: number) => side !== own);
    expect(secrets.map(army => army.length)).toEqual([25, 25]);
    texts.forEach(text => secrets.forEach(army => expect(text).not.toContain(army)));
    expect(texts.join()).toContain(state.armies[own]);
  }
}

export function checkOnPhones(gameId: string): void {
  jest.setTimeout(90_000);
  afterEach(hangUp);

  it('should go from start to end on three phones, through lost connections, and again', async () => {
    const { host, guests, wires, everybody } = await startWithThree(gameId, { SEED: '987654321' });
    expect(host.seats).toContain('you');
    const places = everybody.map(phone => phone.seats.indexOf('you'));
    expect(new Set(places).size).toBe(3);
    guests.forEach(guest => expect([...guest.seats].sort()).toEqual(['guest', 'guest', 'you']));

    await letPlay(everybody, true);
    for (const [i, wire] of wires.entries()) {
      const turn = 5 + i * 8;
      await until(() => everybody.every(phone => isAt(phone, turn)));
      if (hasEnded(host)) break;
      wire.isBlocked = true;
      wire.cut();
      await until(() => guests[i].last!.online.isCut);
      // Everybody else sees who is missing, by player
      const away = places[i + 1];
      const others = everybody.filter(phone => phone !== guests[i]);
      await until(() => others.every(phone => phone.last!.online.seats[away] === 'away'));
      wire.isBlocked = false;
      await until(() => everybody.every(phone => phone.last!.online.seats.join() === HERE));
      await until(() => !guests[i].last!.online.isCut);
    }
    await until(() => everybody.every(hasEnded), 60_000);
    await expectSameGame(host, guests, gameId);
    await until(() => everybody.every(({ last }) => last!.pastGames === 1));
    for (const [i, wire] of wires.entries()) {
      await expectNoSecrets(wire.heard, host, guests[i], gameId);
    }

    // Again needs all three
    await letPlay(everybody, false);
    await host.tell({ do: 'again' });
    await guests[0].tell({ do: 'again' });
    await until(() => host.last!.online.wantsAgain && guests[0].last!.online.wantsAgain);
    expect(hasEnded(host)).toBe(true);
    await guests[1].tell({ do: 'again' });
    await until(() => everybody.every(phone => !hasEnded(phone) && phone.turn === 0));
    if (!isDarkChess(gameId)) {
      const next = everybody.map(phone => phone.seats.indexOf('you'));
      expect(next).toEqual(places.map(place => (place + 2) % 3)); // Somebody else begins
    }
  });

  if (findGame(gameId)?.playerCounts.includes(2)) {
    it('should be for two phones too, where the other one begins the next game', async () => {
      const { host, guest } = await startGame({}, gameId, ['you', 'guest']);
      const place = guest.seats.indexOf('you');
      await letPlay([host, guest], true);
      await until(() => hasEnded(host) && hasEnded(guest), 60_000);
      await expectSameGame(host, [guest], gameId);
      await letPlay([host, guest], false);
      await guest.tell({ do: 'again' });
      await host.tell({ do: 'again' });
      await until(() => !hasEnded(host) && !hasEnded(guest));
      expect(guest.seats.indexOf('you')).toBe(1 - place);
    });
  }

  it('should let the computer go on for a lost phone, and give the seat back', async () => {
    const table = ['you', 'easy', 'guest'];
    const { host, guest, wirePort } = await startGame({}, gameId, table);
    const place = guest.seats.indexOf('you');
    expect([...guest.seats].sort()).toEqual(['easy', 'guest', 'you']);
    await letPlay([host, guest], true);
    await until(() => isAt(guest, 6));
    guest.kill();
    await until(() => host.last!.online.seats[place] === 'away');
    const turn = host.turn;

    await host.tell({ do: 'computer' });
    await until(() => host.seats[place] === 'normal');
    expect(host.last!.online.seats.join()).toBe(HERE);
    await until(() => isAt(host, turn + 6));

    const back = new Phone({
      CONNECT_PORT: `${wirePort}`,
      STORAGE: JSON.stringify(guest.ticket),
    });
    await back.tell({ do: 'join', typed: '127.0.0.1' });
    await until(() => back.isPlaying && host.seats[place] === 'guest');
    expect(back.seats.indexOf('you')).toBe(place);
    await letPlay([back], true);
    await until(() => hasEnded(host) && hasEnded(back), 60_000);
    await expectSameGame(host, [back], gameId);
  });

  it('should go on when one of three leaves for good, also with a friend at the table', async () => {
    const { host, guest } = await startGame({}, gameId, ['you', 'friend', 'guest']);
    const place = guest.seats.indexOf('you');
    expect(guest.seats.filter(seat => seat === 'guest')).toHaveLength(2);
    await letPlay([host, guest], true);
    await until(() => isAt(host, 4) && isAt(guest, 4));
    await guest.tell({ do: 'leave' });
    await until(() => host.last!.online.seats[place] === 'open');
    expect(host.last!.online).toMatchObject({ isOver: false, stage: 'playing' });
    await until(() => guest.last!.online.stage === 'lobby' && !guest.last!.play);
    await host.tell({ do: 'computer' });
    await until(() => hasEnded(host), 60_000);

    // Nobody else is left to ask
    await letPlay([host], false);
    await host.tell({ do: 'again' });
    await until(() => !hasEnded(host));
    expect([...host.seats].sort()).toEqual(['friend', 'normal', 'you']);
  });
}
