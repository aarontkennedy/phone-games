import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import css from './style.css?raw';
import appCss from '../../style.css?raw';
import { load, save } from '../../core/storage';
import { contrast, themes } from '../../test/contrast';
import { answerNewGame, makeContainer, pointer, track } from '../../test/helpers';
import { STEP_MS, mount } from './index';
import { MOVES, SIZE, matches, type State } from './logic';

/** A board with no lines but one swap: 5 5 . 5 across the top, after swapping (0, 2) with (1, 2). */
function oneSwap(): number[] {
  const board = Array.from({ length: SIZE * SIZE }, (_, i) => (Math.floor(i / SIZE) * 2 + (i % SIZE)) % 4);
  board[0] = 5;
  board[1] = 5;
  board[10] = 5;
  return board;
}
const game = (moves = MOVES, score = 0): State => ({ board: oneSwap(), score, moves, over: moves === 0 });

function setup(saved: State | null = null) {
  if (saved) save('matchthree:state', saved);
  const container = makeContainer();
  const unmount = track(mount(container));
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => container.querySelector<T>(sel)!;
  const stored = () => load<State>('matchthree:state', null as unknown as State);
  const status = () => $('[data-status]').textContent;
  const gem = (i: number) => $(`[data-cell="${i}"]`);
  return { container, unmount, $, stored, status, gem };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('Match Three screen', () => {
  it('shows 64 gems, each named by shape and color', () => {
    const { container, gem, status, $ } = setup(game());
    expect(container.querySelectorAll('.mt-cell')).toHaveLength(64);
    expect(gem(0).getAttribute('aria-label')).toBe('pink cross, row 1, column 1');
    expect(gem(8).getAttribute('aria-label')).toBe('green diamond, row 2, column 1');
    expect($('[data-moves]').textContent).toBe('30');
    expect(status()).toMatch(/^Swap two gems side by side/);
  });

  it('swaps two tapped gems, shows the line clearing, then the gems falling', () => {
    const { gem, stored, status, container, $ } = setup(game());
    gem(2).click();
    expect(gem(2).classList.contains('picked')).toBe(true);
    expect(status()).toBe('Now tap a gem beside it to swap them.');
    gem(10).click();
    expect(stored().moves).toBe(MOVES - 1);
    expect(stored().score).toBeGreaterThanOrEqual(30);
    // First the swapped board, with the line about to clear.
    expect([...container.querySelectorAll('.mt-cell.pop')].map((c) => Number((c as HTMLElement).dataset.cell))).toEqual([0, 1, 2]);
    expect($<HTMLButtonElement>('[data-hint]').disabled).toBe(true);
    gem(20).click(); // ignored while the chain shows
    expect(container.querySelector('.picked')).toBeNull();
    vi.advanceTimersByTime(STEP_MS * 10);
    expect(container.querySelector('.pop')).toBeNull();
    expect(status()).toMatch(/^\d+ points/);
    expect($('[data-score]').textContent).toBe(String(stored().score));
    expect(matches(stored().board).size).toBe(0);
  });

  it('a swipe from a gem swaps it with the one it moves toward', () => {
    const { gem, stored } = setup(game());
    pointer(gem(10), 'pointerdown', { x: 100, y: 100 });
    pointer(gem(10), 'pointerup', { x: 100, y: 60 }); // up
    gem(10).click(); // the click after a swipe does nothing more
    expect(stored().moves).toBe(MOVES - 1);
    expect(document.querySelector('.picked')).toBeNull();
  });

  it('ignores short drags, other fingers, swipes off the board and cancelled ones', () => {
    const { gem, stored, $ } = setup(game());
    pointer(gem(0), 'pointerdown', { x: 100, y: 100 });
    pointer(gem(0), 'pointerup', { x: 105, y: 100 }); // a tap, really
    pointer(gem(0), 'pointerdown', { x: 100, y: 100, id: 1 });
    pointer(gem(0), 'pointerup', { x: 100, y: 40, id: 2 });
    pointer(gem(0), 'pointerdown', { x: 100, y: 100 });
    pointer(gem(0), 'pointerup', { x: 100, y: 40 }); // up from the top row: off the board
    pointer(gem(0), 'pointerdown', { x: 100, y: 100 });
    pointer(gem(0), 'pointercancel');
    pointer(gem(0), 'pointerup', { x: 160, y: 100 });
    pointer($('[data-board]'), 'pointerdown', { x: 100, y: 100 }); // not on a gem
    pointer($('[data-board]'), 'pointerup', { x: 160, y: 100 });
    expect(stored().moves).toBe(MOVES); // nothing swapped
  });

  it('a swap that makes no line says so and costs nothing', () => {
    const { gem, status, stored } = setup(game());
    gem(20).click();
    gem(21).click();
    expect(status()).toBe('No line there. A swap must line up three of a kind.');
    expect(stored().moves).toBe(MOVES);
    gem(30).click();
    gem(40).click(); // not side by side: picks the new one instead
    expect(gem(40).classList.contains('picked')).toBe(true);
    gem(40).click(); // and again puts it down
    expect(document.querySelector('.picked')).toBeNull();
  });

  it('Hint outlines the best swap', () => {
    const { $, gem, status } = setup(game());
    $('[data-hint]').click();
    expect(gem(2).classList.contains('hint')).toBe(true);
    expect(gem(10).classList.contains('hint')).toBe(true);
    expect(gem(10).getAttribute('aria-label')).toMatch(/, hint$/);
    expect(status()).toBe('Hint: swap the two outlined gems.');
  });

  it('ends after the last swap, and Play again starts over', () => {
    const { gem, stored, container, status, $ } = setup(game(1, 120));
    gem(2).click();
    gem(10).click();
    expect(stored().over).toBe(true);
    expect(container.querySelector('.overlay')).toBeNull(); // not until the chain has shown
    vi.advanceTimersByTime(STEP_MS * 10);
    expect(container.querySelector('.overlay')!.textContent).toContain('Out of swaps');
    expect(status()).toBe(`That was your last swap. Final score ${stored().score}.`);
    expect($('[data-best]').textContent).toBe(String(stored().score));
    gem(3).click(); // over: nothing happens
    expect(document.querySelector('.picked')).toBeNull();
    pointer(gem(10), 'pointerdown', { x: 100, y: 100 });
    pointer(gem(10), 'pointerup', { x: 100, y: 40 });
    expect(stored().over).toBe(true);
    container.querySelector<HTMLButtonElement>('.overlay button')!.click();
    expect(stored().moves).toBe(MOVES);
    expect(load('matchthree:best', 0)).toBeGreaterThan(120);
  });

  it('asks before throwing away a game in progress, and keeps the game when you come back', () => {
    const first = setup(game(20, 300));
    first.$('[data-new]').click();
    answerNewGame('keep');
    expect(first.stored().moves).toBe(20);
    first.gem(2).click();
    first.gem(10).click();
    first.unmount(); // mid-chain
    const again = setup();
    expect(again.$('[data-moves]').textContent).toBe('19');
    again.$('[data-new]').click();
    answerNewGame('new');
    expect(again.stored().moves).toBe(MOVES);
    expect(again.stored().score).toBe(0);
  });

  it('starts a new game when the saved one is broken, and vibrates on a swap where phones can', () => {
    const vibrate = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrate });
    save('matchthree:state', { board: [] });
    const { $ } = setup();
    expect($('[data-moves]').textContent).toBe('30');
    document.body.replaceChildren();
    const { gem } = setup(game());
    gem(2).click();
    gem(10).click();
    expect(vibrate).toHaveBeenCalledWith(15);
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: undefined });
  });
});

describe('Match Three colors', () => {
  const t = themes(css, '.mt');
  const app = themes(appCss, ':root');
  it.each(['light', 'dark'] as const)('gems stand out from their squares in %s mode', (mode) => {
    const c = t[mode];
    const a = app[mode];
    for (let k = 0; k < 6; k++) {
      expect(contrast(c[`mt-${k}`], a.surface), `mt-${k}`).toBeGreaterThanOrEqual(3);
      expect(contrast(c[`mt-${k}`], a.tint), `mt-${k} picked`).toBeGreaterThanOrEqual(3);
    }
    expect(contrast(a.highlight, a.surface)).toBeGreaterThanOrEqual(3);
  });
});
