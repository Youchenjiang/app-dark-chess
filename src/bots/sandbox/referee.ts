/**
 * The worker that holds the game and the app's computers, and asks the program for its moves
 */

import { ANSWER_LIMIT_MS } from '../guide';
import { findOpenGame } from '../games';
import type { OpenTurn } from '../format';
import { Foul, Referee } from '../referee';
import { Challenger, createCharacterPlayer, playGame, seatOf } from '../series';
import type { FromProgram, FromReferee, Mistake, ToProgram, ToReferee } from './messages';

const scope = globalThis as unknown as {
  onmessage: (event: MessageEvent<ToReferee>) => void;
  postMessage(message: FromReferee): void;
};

/** Starting a worker takes a moment that is not the program's fault */
const START_LIMIT_MS = 3000;
/** A game is shown move by move, but no faster than anybody can look */
const SNAPSHOT_MS = 120;
const LONGEST_MESSAGE = 300;

let breakOff: ((foul: Foul, line: number | null) => void) | null = null;
let isBroken: { message: string; line: number | null } | null = null;

scope.onmessage = async ({ data }) => {
  if (data.type === 'broken') {
    isBroken = data;
    breakOff?.(new Foul(data.message), data.line);
    return;
  }

  const { request, gameNumber, shows, port } = data;
  const { players, level } = request;
  const game = findOpenGame(request.gameId)!;
  const seat = seatOf(gameNumber, players);
  isBroken = null;
  const latest: { mistake: Mistake } = { mistake: { message: '', line: null, turn: null } };
  let number = 0;
  let shownAt = 0;

  /** Send something and wait for the reply with the same number, but not for long */
  const ask = (message: ToProgram, turn: OpenTurn | null, limit: number) =>
    new Promise<unknown>((resolve, reject) => {
      const settle = () => {
        clearTimeout(timer);
        port.onmessage = null;
        breakOff = null;
      };
      const fail = (foul: Foul, line: number | null) => {
        settle();
        latest.mistake = { message: foul.message, line, turn };
        reject(foul);
      };
      const timer = setTimeout(
        () => fail(new Foul(`想太久，超過 ${limit / 1000} 秒`), null),
        limit
      );
      port.onmessage = ({ data: said }: MessageEvent<FromProgram>) => {
        // Whatever it sends, only a reply to what was asked counts
        if (said?.number !== number) return;
        if (said.type === 'error') {
          const text = String(said.message).slice(0, LONGEST_MESSAGE);
          fail(new Foul(text), typeof said.line === 'number' ? said.line : null);
        } else {
          settle();
          latest.mistake = { message: '', line: null, turn };
          resolve(said.type === 'answer' ? said.answer : null);
        }
      };
      breakOff = fail;
      if (isBroken) fail(new Foul(isBroken.message), isBroken.line);
      else port.postMessage(message);
    });

  const challenger: Challenger = {
    begin: async () => {
      const map = game.map(players);
      await ask({ type: 'begin', gameId: game.id, players, map }, null, START_LIMIT_MS);
    },
    answer(turn, view) {
      number++;
      const shown = game.canLookAhead ? view : null;
      return ask({ type: 'turn', number, turn, view: shown }, turn, ANSWER_LIMIT_MS);
    },
  };

  const onStep = (referee: Referee) => {
    const isOver = referee.result !== null;
    if (!shows || (!isOver && Date.now() - shownAt < SNAPSHOT_MS)) return;
    shownAt = Date.now();
    const { cells, counts, sides } = referee.turnFor(seat);
    scope.postMessage({
      type: 'snapshot',
      snapshot: { gameId: game.id, players, seat, cells, counts, sides, marks: referee.marks },
    });
  };

  const random = Math.random;
  const { character } = request;
  const player = character ? createCharacterPlayer(character, random) : challenger;
  const report = await playGame(player, { game, players, level, seat, random, onStep });
  // An answer that is against the rules turns up only after it has been taken in
  const mistake = report.outcome === 'foul' ? { ...latest.mistake, message: report.reason } : null;
  scope.postMessage({ type: 'game', report, mistake });
};
