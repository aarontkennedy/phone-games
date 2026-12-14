import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import css from './style.css?raw';
import appCss from '../../style.css?raw';
import { load, save } from '../../core/storage';
import { contrast, themes } from '../../test/contrast';
import { answerNewGame, makeContainer, pointer, press, setHidden, track } from '../../test/helpers';
import { SPEEDS, mount } from './index';
import { SIZE, type State } from './logic';

const at = (r: number, c: number) => r * SIZE + c;
const game = (head = 6, length = 3, food = at(0, 0)): State => ({
  snake: Array.from({ length }, (_, i) => at(6, head - i)),
  dir: 'right',
  queued: [],
  food,
  score: length - 3,
  end: null,
});

function setup(saved: State | null = null) {
  if (saved) save('snake:state', saved);
  const container = makeContainer();
  const unmount = track(mount(container));
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => container.querySelector<T>(sel)!;
  const stored = () => load<State>('snake:state', null as unknown as State);
  const status = () => $('[data-status]').textContent;
  const head = () => [...container.querySelectorAll('.sn-cell')].findIndex((c) => c.classList.contains('head'));
  return { container, unmount, $, stored, status, head };
}

const medium = SPEEDS.medium;

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  setHidden(false);
});

describe('Snake screen', () => {
  it('waits for you to start, then moves on its own', () => {
    const { container, status, head, $ } = setup();
    expect(container.querySelectorAll('.sn-cell')).toHaveLength(SIZE * SIZE);
    expect(container.querySelectorAll('.sn-cell.body')).toHaveLength(2);
    expect(container.querySelectorAll('.sn-cell.food')).toHaveLength(1);
    expect(status()).toMatch(/^Swipe, or tap an arrow, to start/);
    vi.advanceTimersByTime(medium * 5);
    expect(head()).toBe(at(6, 6)); // still waiting
    $('[data-dir="up"]').click();
    expect(status()).toMatch(/^Eat the red dots/);
    vi.advanceTimersByTime(medium);
    expect(head()).toBe(at(5, 6));
    vi.advanceTimersByTime(medium);
    expect(head()).toBe(at(4, 6));
  });

  it('steers with swipes and arrow keys', () => {
    const { $, head } = setup(game());
    const board = $('[data-board]');
    pointer(board, 'pointerdown', { x: 100, y: 100 });
    pointer(board, 'pointerup', { x: 100, y: 160 }); // down
    board.click(); // the click after a swipe doesn't pause
    vi.advanceTimersByTime(medium);
    expect(head()).toBe(at(7, 6));
    press('ArrowRight');
    vi.advanceTimersByTime(medium);
    expect(head()).toBe(at(7, 7));
  });

  it('a tap on the board, or the space bar, pauses and goes on', () => {
    const { $, head, status } = setup(game());
    $('[data-board]').click(); // not started yet: starts
    vi.advanceTimersByTime(medium);
    expect(head()).toBe(at(6, 7));
    $('[data-board]').click();
    expect(status()).toBe('Paused. Swipe, or tap an arrow, to go on.');
    vi.advanceTimersByTime(medium * 3);
    expect(head()).toBe(at(6, 7));
    press(' ');
    vi.advanceTimersByTime(medium);
    expect(head()).toBe(at(6, 8));
    press(' ');
    vi.advanceTimersByTime(medium * 3);
    expect(head()).toBe(at(6, 8));
    press('x'); // not a key it uses
  });

  it('pauses by itself when the app is hidden or you leave, and picks up where you left off', () => {
    const first = setup(game());
    first.$('[data-dir="up"]').click();
    vi.advanceTimersByTime(medium * 2);
    setHidden(true);
    vi.advanceTimersByTime(medium * 3);
    expect(first.head()).toBe(at(4, 6));
    setHidden(false);
    first.$('[data-dir="up"]').click(); // already going up: just goes on
    vi.advanceTimersByTime(medium);
    expect(first.head()).toBe(at(3, 6));
    first.unmount();
    const again = setup();
    expect(again.head()).toBe(at(3, 6));
    expect(again.status()).toBe('Paused. Swipe, or tap an arrow, to go on.');
    vi.advanceTimersByTime(medium * 3);
    expect(again.head()).toBe(at(3, 6));
  });

  it('eats, grows and scores', () => {
    const { $, stored } = setup(game(6, 3, at(6, 8)));
    $('[data-dir="right"]').click();
    vi.advanceTimersByTime(medium * 2);
    expect(stored().snake).toHaveLength(4);
    expect($('[data-score]').textContent).toBe('1');
    expect($('[data-best]').textContent).toBe('1');
  });

  it('ends at the wall, stays ended, and Play again starts over', () => {
    const { $, stored, status, container } = setup(game(SIZE - 2, 5));
    $('[data-dir="right"]').click();
    vi.advanceTimersByTime(medium * 3);
    expect(stored().end).toBe('wall');
    expect(status()).toBe('The snake ran into the wall. Score 2.');
    expect(container.querySelector('.overlay')!.textContent).toContain('Game over');
    const before = JSON.stringify(stored());
    $('[data-dir="up"]').click();
    $('[data-board]').click();
    press(' ');
    vi.advanceTimersByTime(medium * 5);
    expect(JSON.stringify(stored())).toBe(before);
    expect($('[data-best]').textContent).toBe('2');
    container.querySelector<HTMLButtonElement>('.overlay button')!.click();
    expect(stored().snake).toHaveLength(3);
    expect(status()).toMatch(/^Swipe, or tap an arrow, to start/);
  });

  it('says when it ran into itself, and when it filled the board', () => {
    const self: State = { snake: [at(6, 6), at(6, 7), at(7, 7), at(7, 6), at(7, 5)], dir: 'left', queued: ['down'], food: at(0, 0), score: 2, end: null };
    const a = setup(self);
    a.$('[data-board]').click();
    vi.advanceTimersByTime(medium);
    expect(a.status()).toBe('The snake ran into itself. Score 2.');
    a.unmount();
    const path: number[] = [];
    for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) path.push(at(r, r % 2 ? SIZE - 1 - c : c));
    const body = path.slice(0, -1).reverse();
    const b = setup({ snake: body, dir: 'right', queued: [], food: path.at(-1)!, score: body.length - 3, end: null });
    b.$('[data-board]').click();
    vi.advanceTimersByTime(medium);
    expect(b.status()).toBe(`The snake fills the whole board. Score ${body.length - 2}!`);
    expect(b.container.querySelector('.overlay')!.textContent).toContain('You filled the board!');
  });

  it('changes speed from Settings, at once', () => {
    const { $, head } = setup(game());
    expect($('[data-speed="medium"]').getAttribute('aria-pressed')).toBe('true');
    $('[data-dir="right"]').click();
    $('[data-speed="fast"]').click();
    expect(load('snake:speed', '')).toBe('fast');
    vi.advanceTimersByTime(SPEEDS.fast);
    expect(head()).toBe(at(6, 7));
    $('[data-board]').click(); // pause
    $('[data-speed="slow"]').click(); // while paused: still paused
    vi.advanceTimersByTime(SPEEDS.slow * 2);
    expect(head()).toBe(at(6, 7));
  });

  it('remembers the speed, and ignores a broken one', () => {
    save('snake:speed', 'slow');
    const a = setup(game());
    expect(a.$('[data-speed="slow"]').getAttribute('aria-pressed')).toBe('true');
    a.unmount();
    save('snake:speed', 'toString');
    const b = setup(game());
    expect(b.$('[data-speed="medium"]').getAttribute('aria-pressed')).toBe('true');
  });

  it('New pauses and asks first in a game in progress', () => {
    const { $, stored, head } = setup(game(6, 6));
    $('[data-dir="up"]').click();
    $('[data-new]').click();
    answerNewGame('keep');
    vi.advanceTimersByTime(medium * 2);
    expect(head()).toBe(at(6, 6)); // paused while it asked
    $('[data-new]').click();
    answerNewGame('new');
    expect(stored().snake).toHaveLength(3);
  });

  it('starts a new game when the saved one is broken, and vibrates at the end where phones can', () => {
    const vibrate = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrate });
    save('snake:state', { snake: [] });
    const { $, head, status } = setup();
    expect(head()).toBe(at(6, 6));
    expect(status()).toMatch(/^Swipe, or tap an arrow, to start/);
    $('[data-dir="up"]').click();
    vi.advanceTimersByTime(medium * 8);
    expect(vibrate).toHaveBeenCalledWith(15);
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: undefined });
  });
});

describe('Snake colors', () => {
  const t = themes(css, '.sn');
  const app = themes(appCss, ':root');
  it.each(['light', 'dark'] as const)('the snake, its eye and the food stand out in %s mode', (mode) => {
    const c = t[mode];
    const a = app[mode];
    expect(contrast(c['sn-body'], a.board)).toBeGreaterThanOrEqual(3);
    expect(contrast(c['sn-head'], a.board)).toBeGreaterThanOrEqual(3);
    expect(contrast(c['sn-eye'], c['sn-head'])).toBeGreaterThanOrEqual(3);
    expect(contrast(c['sn-food'], a.board)).toBeGreaterThanOrEqual(3);
  });
});
