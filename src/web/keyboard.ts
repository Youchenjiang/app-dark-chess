/// <reference lib="dom" />
/**
 * For a mouse and a keyboard: arrow keys walk over the board, and an icon shows its name while
 * the mouse rests on it. Tab, Enter and Escape already work.
 */

const CELL = '[data-testid^="cell-"]';

/** Right and down */
const STEPS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** Nearest cell that way; by where cells are drawn, so it suits a board of any shape */
function nextCell(from: Element, cells: Element[], [right, down]: [number, number]) {
  const middle = (cell: Element) => {
    const { left, top, width, height } = cell.getBoundingClientRect();
    return { x: left + width / 2, y: top + height / 2 };
  };
  const start = middle(from);
  let best: Element | null = null;
  let bestCost = Infinity;
  for (const cell of cells) {
    const { x, y } = middle(cell);
    const ahead = (x - start.x) * right + (y - start.y) * down;
    const aside = Math.abs((x - start.x) * down) + Math.abs((y - start.y) * right);
    const cost = ahead + aside * 3;
    if (ahead > 1 && cost < bestCost) {
      best = cell;
      bestCost = cost;
    }
  }
  return best;
}

export function installKeyboard(): void {
  /** Where the arrows go on from after something else had the focus */
  let lastCell: string | null = null;

  document.addEventListener('keydown', event => {
    const step = STEPS[event.key];
    if (!step || event.altKey || event.ctrlKey || event.metaKey) return;
    if (document.querySelector('[aria-modal="true"]')) return;
    const cells = [...document.querySelectorAll(CELL)];
    if (cells.length === 0) return;
    const from = document.activeElement?.closest(CELL);
    const next = from
      ? nextCell(from, cells, step)
      : (cells.find(cell => cell.getAttribute('data-testid') === lastCell) ?? cells[0]);
    event.preventDefault();
    if (!(next instanceof HTMLElement)) return;
    next.focus();
    lastCell = next.getAttribute('data-testid');
  });

  document.addEventListener('mouseover', event => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest('[role="button"][aria-label]');
    if (!(button instanceof HTMLElement) || button.matches(CELL) || button.textContent) return;
    button.title = button.getAttribute('aria-label') ?? '';
  });
}
