/**
 * @jest-environment jsdom
 */
/// <reference lib="dom" />

import { BackHandler } from 'react-native';
import { installBackButton } from '../../../src/web/backButton';
import { installKeyboard } from '../../../src/web/keyboard';

/** jsdom goes back a moment later, as browsers do */
const goBack = () =>
  new Promise(resolve => {
    window.addEventListener('popstate', () => setTimeout(resolve, 0), { once: true });
    window.history.back();
  });

describe('back button in a browser', () => {
  let screen = 'game';
  const onBack = jest.fn(() => {
    if (screen === 'home') return false;
    screen = 'home';
    return true;
  });

  beforeAll(() => {
    installBackButton();
    BackHandler.addEventListener('hardwareBackPress', onBack);
  });

  it('closes an open dialog first', async () => {
    document.body.innerHTML = '<div aria-modal="true"></div>';
    const close = jest.fn();
    document.addEventListener('keyup', event => close(event.key), { once: true });
    await goBack();
    expect(close).toHaveBeenCalledWith('Escape');
    expect(onBack).not.toHaveBeenCalled();
    document.body.innerHTML = '';
  });

  it('goes back a screen, and stays on the page', async () => {
    await goBack();
    expect(screen).toBe('home');
    expect(window.history.state).not.toBeNull();
  });

  it('lets people leave from the home screen, and guards the page again on the next press', async () => {
    await goBack();
    expect(window.history.state).toBeNull();
    window.dispatchEvent(new Event('pointerdown'));
    expect(window.history.state).not.toBeNull();
  });

  it('forgets a handler that was removed', async () => {
    const other = jest.fn(() => true);
    BackHandler.addEventListener('hardwareBackPress', other).remove();
    await goBack();
    expect(other).not.toHaveBeenCalled();
  });
});

describe('mouse and keyboard', () => {
  const press = (key: string) =>
    (document.activeElement ?? document.body).dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true })
    );
  const focused = () => document.activeElement?.getAttribute('data-testid');

  beforeAll(installKeyboard);

  // Two rows of three
  beforeEach(() => {
    document.body.innerHTML =
      [0, 1, 2, 3, 4, 5]
        .map(i => `<button role="button" aria-label="第${i}個" data-testid="cell-${i}"></button>`)
        .join('') + '<button role="button" aria-label="悔棋"></button>';
    document.querySelectorAll('[data-testid]').forEach((cell, i) => {
      cell.getBoundingClientRect = () =>
        ({ left: (i % 3) * 10, top: Math.floor(i / 3) * 10, width: 10, height: 10 }) as DOMRect;
    });
  });

  it('walks over the board with the arrow keys and stops at its edge', () => {
    const path = ['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowUp'];
    expect(
      path.map(key => {
        press(key);
        return focused();
      })
    ).toEqual(['cell-0', 'cell-1', 'cell-4', 'cell-4', 'cell-3', 'cell-0']);
  });

  it('leaves the arrow keys alone while a dialog is open', () => {
    document.body.insertAdjacentHTML('beforeend', '<div aria-modal="true"></div>');
    press('ArrowRight');
    expect(document.activeElement).toBe(document.body);
  });

  it('names an icon under the mouse, but not every position on the board', () => {
    const hover = (label: string) => {
      const button = document.querySelector<HTMLElement>(`[aria-label="${label}"]`)!;
      button.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      return button.title;
    };
    expect(hover('悔棋')).toBe('悔棋');
    expect(hover('第1個')).toBe('');
  });
});
