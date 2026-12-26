/**
 * @jest-environment jsdom
 */
/// <reference lib="dom" />

import { playSound, prepareSounds } from '../../../src/ui/sounds.web';

jest.mock('expo-asset', () => ({
  Asset: { fromModule: (file: number) => ({ uri: `/sounds/${file}` }) },
}));

const start = jest.fn();
const resume = jest.fn(function (this: { state: string }) {
  this.state = 'running';
  return Promise.resolve();
});
const made = jest.fn();

class FakeAudioContext {
  state = 'suspended';
  resume = resume;
  decodeAudioData = () => Promise.resolve({});
  createBufferSource = () => ({ connect: jest.fn(), start });
  constructor() {
    made(this);
  }
}

const press = () => window.dispatchEvent(new Event('pointerup'));
const settle = () => new Promise(resolve => setTimeout(resolve, 0));

describe('sounds in a browser', () => {
  beforeAll(() => {
    Object.assign(window, {
      AudioContext: FakeAudioContext,
      fetch: jest.fn(() => Promise.resolve({ arrayBuffer: () => Promise.resolve({}) })),
    });
  });

  it('loads nothing and stays silent before the first press', async () => {
    await prepareSounds();
    await playSound('flip');
    expect(made).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('plays after a press', async () => {
    press();
    await settle();
    await playSound('flip');
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('comes back with the next press after the page was silenced', async () => {
    made.mock.calls[0][0].state = 'suspended';
    await playSound('move');
    expect(start).toHaveBeenCalledTimes(1);
    press();
    await playSound('move');
    expect(start).toHaveBeenCalledTimes(2);
    expect(made).toHaveBeenCalledTimes(1);
  });
});
