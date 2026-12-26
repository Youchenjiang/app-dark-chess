/**
 * What a web page calls to let a pasted program play
 *
 * The program must not get at the page, at what the app has saved, or at the network. Three
 * things see to that, each by itself enough for its part:
 * - the frame is sandboxed without an origin of its own, so nothing saved can be reached and the
 *   page around it cannot be touched;
 * - its content policy allows no connection at all, and workers started in it inherit that;
 * - the program runs in a worker, which has no page, and which the frame ends when time is up.
 */

import type { FromFrame, SeriesRequest, ToFrame } from './messages';

export interface SandboxParts {
  /** The bundled text of program.ts, referee.ts and frame.ts */
  program: string;
  referee: string;
  frame: string;
}

const POLICY = [
  "default-src 'none'",
  "script-src 'unsafe-inline' blob:",
  'worker-src blob:',
  "connect-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

/** Text for inside a script tag: a closing tag in it must not close anything */
const toScriptText = (text: string) => JSON.stringify(text).replace(/</g, '\\u003c');

export function toFrameHtml({ program, referee, frame }: SandboxParts): string {
  return [
    '<!doctype html><meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="${POLICY}">`,
    `<script>const __PROGRAM__ = ${toScriptText(program)};`,
    `const __REFEREE__ = ${toScriptText(referee)};</script>`,
    `<script>${frame.replace(/<\/script/gi, '<\\/script')}</script>`,
  ].join('\n');
}

const STOP_LIMIT_MS = 1000;

export interface Series {
  stop(): void;
}

type Heard = Exclude<FromFrame, { type: 'ready' }>;

/** Starts a series; `onMessage` hears of every game, and of the end unless it was stopped */
export function startSeries(
  parts: SandboxParts,
  request: SeriesRequest,
  onMessage: (message: Heard) => void
): Series {
  const element = document.createElement('iframe');
  // Without allow-same-origin the browser gives it an origin nobody else has
  element.setAttribute('sandbox', 'allow-scripts');
  element.setAttribute('aria-hidden', 'true');
  element.style.display = 'none';
  element.srcdoc = toFrameHtml(parts);

  const close = () => {
    clearTimeout(closing);
    window.removeEventListener('message', hear);
    element.remove();
  };
  let closing: ReturnType<typeof setTimeout> | undefined;
  let isStopped = false;
  const hear = (event: MessageEvent<FromFrame>) => {
    if (event.source !== element.contentWindow) return;
    const { data } = event;
    if (data.type === 'done') close();
    if (isStopped) return;
    if (data.type === 'ready') {
      const message: ToFrame = { type: 'start', request };
      element.contentWindow!.postMessage(message, '*');
      return;
    }
    onMessage(data);
  };
  window.addEventListener('message', hear);
  document.body.appendChild(element);
  return {
    stop() {
      isStopped = true;
      // The frame ends the workers and says so; taking it away would do too, only later
      const message: ToFrame = { type: 'stop' };
      element.contentWindow?.postMessage(message, '*');
      closing = setTimeout(close, STOP_LIMIT_MS);
    },
  };
}

/** One core stays free for the page itself */
export const countLanes = () => Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 2) - 1));
