/**
 * Runs inside the frame: starts the workers, and ends them
 */

import { cleanCode, countLinesBefore, toOwnLine, toWorkerText } from './lines';
import type { FromFrame, FromReferee, SeriesRequest, ToFrame, ToReferee } from './messages';

/** Put there by whoever made the frame */
declare const __PROGRAM__: string;
declare const __REFEREE__: string;

/** After this many games lost to mistakes there is something to mend first */
const MOST_FOULS = 3;

const scope = globalThis as unknown as {
  parent: { postMessage(message: FromFrame, origin: string): void };
  onmessage: (event: MessageEvent<ToFrame>) => void;
};
const tell = (message: FromFrame) => scope.parent.postMessage(message, '*');

const startWorker = (text: string) => {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/javascript' }));
  const worker = new Worker(url);
  return { worker, url };
};

let stop: (() => void) | null = null;

function start(request: SeriesRequest): void {
  const text = toWorkerText(__PROGRAM__, cleanCode(request.code));
  const running = new Set<Worker>();
  let next = 0;
  let finished = 0;
  let fouls = 0;
  let isOver = false;

  const end = () => {
    isOver = true;
    running.forEach(worker => worker.terminate());
    running.clear();
  };
  stop = end;

  const openLane = (lane: number) => {
    const referee = startWorker(__REFEREE__);
    running.add(referee.worker);
    let program: ReturnType<typeof startWorker> | null = null;

    const endProgram = () => {
      if (!program) return;
      program.worker.terminate();
      running.delete(program.worker);
      URL.revokeObjectURL(program.url);
      program = null;
    };

    const playNext = () => {
      if (next >= request.games) {
        referee.worker.terminate();
        running.delete(referee.worker);
        return;
      }
      // A new worker each game: nothing is left over from the one before. Habits need none.
      program = startWorker(request.character ? '' : text);
      running.add(program.worker);
      program.worker.onerror = event => {
        event.preventDefault();
        const message = String(event.message ?? '程式讀不進來')
          .replace(/^Uncaught /, '')
          .slice(0, 300);
        const broken: ToReferee = {
          type: 'broken',
          message,
          line: toOwnLine(event.lineno, countLinesBefore(__PROGRAM__)),
        };
        referee.worker.postMessage(broken);
      };
      const { port1, port2 } = new MessageChannel();
      program.worker.postMessage(null, [port1]);
      const play: ToReferee = {
        type: 'play',
        request: { ...request, code: '' },
        gameNumber: next++,
        shows: lane === 0,
        port: port2,
      };
      referee.worker.postMessage(play, [port2]);
    };

    referee.worker.onmessage = ({ data }: MessageEvent<FromReferee>) => {
      if (isOver) return;
      tell(data);
      if (data.type !== 'game') return;
      endProgram();
      finished++;
      if (data.report.outcome === 'foul') fouls++;
      if (finished === request.games || fouls >= MOST_FOULS) {
        end();
        tell({ type: 'done' });
      } else {
        playNext();
      }
    };
    playNext();
  };

  for (let lane = 0; lane < Math.min(request.lanes, request.games); lane++) openLane(lane);
}

scope.onmessage = ({ data }) => {
  stop?.();
  stop = null;
  if (data.type === 'start') start(data.request);
  else tell({ type: 'done' });
};
tell({ type: 'ready' });
