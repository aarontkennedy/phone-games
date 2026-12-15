import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import css from './style.css?raw';
import appCss from '../../style.css?raw';
import { load, save } from '../../core/storage';
import { contrast, themes } from '../../test/contrast';
import { answerNewGame, makeContainer, pointer, track } from '../../test/helpers';
import { POP_MS, mount } from './index';
import { COLS, H, LAUNCH_X, LAUNCH_Y, ROWS, W, isSlot, newGame, rowEvery, type State } from './logic';

function setup(saved: State | null = null) {
  if (saved) save('bubbles:state', saved);
  const container = makeContainer();
  const unmount = track(mount(container));
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => container.querySelector<T>(sel)!;
  const stored = () => load<State>('bubbles:state', null as unknown as State);
  const status = () => $('[data-status]').textContent;
  // A 320 by 440 field at the top left of the page, so board units are pixels.
  $('[data-field]').getBoundingClientRect = () => ({ left: 0, top: 0, width: W, height: H, right: W, bottom: H, x: 0, y: 0, toJSON: () => ({}) });
  const board = () => $('[data-board]');
  const tapAt = (x: number, y: number) => {
    pointer(board(), 'pointerdown', { x, y });
    pointer(board(), 'pointerup', { x, y });
  };
  /** The end of the aim line nearest the shooter: where it first heads. */
  const aimLine = () => $('[data-aim]').getAttribute('points')!;
  const heading = () => {
    const [, second] = aimLine().split(' ');
    const [x, y] = second.split(',').map(Number);
    return Math.atan2(x - LAUNCH_X, LAUNCH_Y - y);
  };
  const bubbles = () => container.querySelectorAll('[data-bubbles] .bb-bubble').length;
  return { container, unmount, $, stored, status, board, tapAt, aimLine, heading, bubbles };
}

/** A board with the given bubbles: [place, kind] pairs. */
function board(bubbles: [number, number][], extra: Partial<State> = {}): State {
  const cells = Array<number>(ROWS * COLS).fill(-1);
  for (const [i, k] of bubbles) cells[i] = k;
  return { cells, shift: 0, current: 0, next: 0, level: 1, score: 0, misses: 0, over: false, ...extra };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('Bubble Shooter screen', () => {
  it('shows the bubbles, the one waiting, the next one, and the aim line straight up', () => {
    const { $, status, bubbles, heading } = setup(board([[0, 1], [1, 2]], { current: 1, next: 2 }));
    expect(bubbles()).toBe(2);
    expect($('[data-shooter] .bb-k1')).not.toBeNull();
    expect($('[data-swap]').getAttribute('aria-label')).toBe('Swap for the next bubble, a green diamond');
    expect(Math.abs(heading())).toBeLessThan(0.1);
    expect(status()).toBe(`Drag to aim, let go to shoot. A new row after ${rowEvery(1)} misses.`);
    expect($('[data-level]').textContent).toBe('1');
  });

  it('a tap aims at your finger and shoots; the bubble flies, then sticks', () => {
    const { tapAt, stored, $, bubbles, status } = setup(board([[0, 1], [7, 2]], { current: 0, next: 1 }));
    tapAt(LAUNCH_X, 100);
    expect(stored().misses).toBe(1);
    expect($<HTMLButtonElement>('[data-shoot]').disabled).toBe(true); // in flight
    expect(bubbles()).toBe(2); // not there yet
    vi.advanceTimersByTime(1000);
    expect(bubbles()).toBe(3);
    expect($<HTMLButtonElement>('[data-shoot]').disabled).toBe(false);
    expect(status()).toBe(`Drag to aim, let go to shoot. A new row after ${rowEvery(1) - 1} misses.`);
  });

  it('dragging turns the aim; letting go below the shooter keeps it without shooting', () => {
    const { board: b, heading, stored } = setup(board([[0, 1]], { current: 0 }));
    pointer(b(), 'pointerdown', { x: LAUNCH_X, y: 200 });
    pointer(b(), 'pointermove', { x: LAUNCH_X + 100, y: LAUNCH_Y - 100 });
    expect(heading()).toBeCloseTo(Math.PI / 4, 1);
    pointer(b(), 'pointermove', { x: 10, y: 10, id: 2 }); // another finger
    expect(heading()).toBeCloseTo(Math.PI / 4, 1);
    pointer(b(), 'pointerup', { x: LAUNCH_X + 100, y: LAUNCH_Y + 20 });
    expect(stored().misses).toBe(0); // nothing shot
    expect(heading()).toBeCloseTo(Math.PI / 4, 1);
    pointer(b(), 'pointerdown', { x: LAUNCH_X, y: 200 });
    pointer(b(), 'pointercancel');
    pointer(b(), 'pointerup', { x: LAUNCH_X, y: 200 });
    expect(stored().misses).toBe(0);
  });

  it('with no layout, a touch shoots nothing', () => {
    const { $, tapAt, stored } = setup();
    $('[data-field]').getBoundingClientRect = () => ({ left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON: () => ({}) });
    tapAt(100, 100);
    expect(stored()).toBeNull();
  });

  it('a keyboard click on the board shoots, but not a click from a finger', () => {
    const { board: b, stored } = setup(board([[0, 1]]));
    b().dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(stored().misses).toBe(0);
    b().dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    expect(stored().misses).toBe(1);
  });

  it('three of a kind pop, and their bubbles go after a moment', () => {
    const vibrate = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrate });
    const { $, stored, status, bubbles, container } = setup(board([[3, 1], [4, 1], [COLS + 4, 2], [0, 0]], { current: 1, next: 0 }));
    $('[data-shoot]').click();
    vi.advanceTimersByTime(400);
    expect(stored().score).toBe(50);
    expect(bubbles()).toBe(1);
    expect(container.querySelectorAll('.bb-pop')).toHaveLength(3);
    expect(container.querySelectorAll('.bb-drop')).toHaveLength(1);
    expect(status()).toMatch(/^Popped 3, dropped 1: \+50\. /);
    expect($('[data-score]').textContent).toBe('50');
    expect($('[data-best]').textContent).toBe('50');
    expect(vibrate).toHaveBeenCalledWith(15);
    vi.advanceTimersByTime(POP_MS);
    expect(container.querySelectorAll('.bb-pop')).toHaveLength(0);
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: undefined });
  });

  it('a pop with nothing falling says so too', () => {
    const { $, status } = setup(board([[3, 1], [4, 1], [0, 0]], { current: 1, next: 0 }));
    $('[data-shoot]').click();
    vi.advanceTimersByTime(600);
    expect(status()).toMatch(/^Popped 3: \+30\. /);
  });

  it('two pops quickly: the first one\'s bubbles make way for the second', () => {
    const s = board([[3, 1], [4, 1], [0, 0], [1, 0], [6, 2], [COLS + 5, 2]], { current: 1, next: 2 });
    const { $, container } = setup(s);
    $('[data-shoot]').click();
    vi.advanceTimersByTime(400);
    expect(container.querySelectorAll('.bb-pop').length).toBeGreaterThan(0);
    $('[data-shoot]').click(); // the 2 lands beside the other 2s, under 6 and 13
    vi.advanceTimersByTime(400);
    vi.advanceTimersByTime(POP_MS);
    expect(container.querySelectorAll('.bb-pop')).toHaveLength(0);
  });

  it('says when a new row came down, and when the board is cleared', () => {
    const a = setup(board([[0, 0], [1, 1], [2, 0]], { current: 1, next: 1, misses: rowEvery(1) - 1 }));
    a.$('[data-shoot]').click();
    vi.advanceTimersByTime(600);
    expect(a.status()).toMatch(/^A new row came down\. /);
    a.unmount();
    const b = setup(board([[3, 1], [4, 1]], { current: 1, next: 1 }));
    b.$('[data-shoot]').click();
    vi.advanceTimersByTime(600);
    expect(b.status()).toMatch(/^Board cleared! \+130\. /);
    expect(b.$('[data-level]').textContent).toBe('2');
  });

  it('the next bubble swaps with the waiting one', () => {
    const { $, stored } = setup(board([[0, 1], [1, 2]], { current: 1, next: 2 }));
    $('[data-swap]').click();
    expect(stored()).toMatchObject({ current: 2, next: 1 });
    expect($('[data-shooter] .bb-k2')).not.toBeNull();
    // Touching it doesn't aim or shoot.
    pointer($('[data-swap]'), 'pointerdown', { x: 200, y: 400 });
    pointer($('[data-swap]'), 'pointerup', { x: 200, y: 400 });
    $('[data-swap]').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    expect(stored().misses).toBe(0);
  });

  it('Hint points the aim at a good shot, and says to swap when that helps', () => {
    const { $, status, stored, heading } = setup(board([[3, 1], [4, 1], [0, 2]], { current: 2, next: 1 }));
    $('[data-hint]').click();
    expect(status()).toBe('Hint: swap bubbles, then shoot along the dotted line.');
    $('[data-swap]').click();
    expect(status()).toBe('Hint: shoot along the dotted line.');
    expect(Math.abs(heading())).toBeLessThan(0.2);
    $('[data-shoot]').click();
    vi.advanceTimersByTime(600);
    expect(stored().score).toBe(30);
  });

  it('turning the aim clears the hint', () => {
    const { $, status } = setup(board([[3, 1], [4, 1], [0, 2]], { current: 1, next: 2 }));
    $('[data-hint]').click();
    pointer($('[data-hold="right"]'), 'pointerdown');
    vi.advanceTimersByTime(100);
    pointer($('[data-hold="right"]'), 'pointerup');
    expect(status()).toMatch(/^Drag to aim/);
  });

  it('holding an arrow button, or key, turns the aim; a keyboard click turns it a step', () => {
    const { $, heading } = setup(board([[0, 1]]));
    pointer($('[data-hold="left"]'), 'pointerdown');
    vi.advanceTimersByTime(300);
    pointer($('[data-hold="left"]'), 'pointerleave');
    const left = heading();
    expect(left).toBeLessThan(-0.2);
    vi.advanceTimersByTime(300);
    expect(heading()).toBe(left); // let go: it stops
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    vi.advanceTimersByTime(600);
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowLeft' })); // not the key held
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowRight' }));
    expect(heading()).toBeGreaterThan(left + 0.4);
    const at = heading();
    $('[data-hold="right"]').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    expect(heading()).toBeGreaterThan(at);
    $('[data-hold="right"]').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })); // a finger's: the hold did it
    $('[data-hint]').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 })); // not an arrow
    pointer($('[data-shoot]'), 'pointerdown'); // not an arrow
  });

  it('space or the up arrow shoots', () => {
    const { stored } = setup(board([[0, 1], [7, 2]]));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    vi.advanceTimersByTime(1000);
    expect(stored().misses).toBe(1);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' })); // still flying: ignored
    vi.advanceTimersByTime(1000);
    expect(stored().misses).toBe(2);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(stored().misses).toBe(2);
  });

  it('a bubble reaching the line ends the game, after it lands', () => {
    const bubbles: [number, number][] = [];
    for (let r = 0; r < ROWS - 1; r++) for (let c = 0; c < COLS; c++) if (isSlot(r, c, 0)) bubbles.push([r * COLS + c, (r + c) % 2]);
    const { $, container, stored, status, tapAt } = setup(board(bubbles, { current: 2, next: 2, score: 40 }));
    $('[data-shoot]').click();
    expect(stored().over).toBe(true);
    expect(container.querySelector('.overlay')).toBeNull();
    vi.advanceTimersByTime(600);
    expect(container.querySelector('.overlay')!.textContent).toContain('Game over');
    expect(status()).toBe('The bubbles reached the line. Score 40, on level 1.');
    expect($<HTMLButtonElement>('[data-hint]').disabled).toBe(true);
    expect($('[data-swap]').hidden).toBe(true);
    expect($('[data-aim]').getAttribute('points')).toBe('');
    tapAt(LAUNCH_X, 100);
    pointer($('[data-hold="left"]'), 'pointerdown');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    $('[data-hold="left"]').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    expect(stored().over).toBe(true);
    container.querySelector<HTMLButtonElement>('.overlay button')!.click();
    expect(stored().over).toBe(false);
    expect(stored().score).toBe(0);
  });

  it('New asks first in a game in progress', () => {
    const { $, stored, tapAt } = setup(board([[0, 1], [7, 2]], { current: 0, next: 0 }));
    tapAt(LAUNCH_X, 100);
    $('[data-new]').click();
    answerNewGame('keep');
    expect(stored().misses).toBe(1);
    $('[data-new]').click();
    answerNewGame('new');
    expect(stored().misses).toBe(0);
    expect(stored().cells.filter((k) => k >= 0).length).toBeGreaterThan(20);
  });

  it('starts a new game when the saved one is broken, and keeps the best score', () => {
    save('bubbles:state', { cells: 'none' });
    save('bubbles:best', 900);
    const { $ } = setup();
    expect($('[data-score]').textContent).toBe('0');
    expect($('[data-best]').textContent).toBe('900');
  });

  it('a game left mid-flight comes back with the bubble landed', () => {
    const a = setup(board([[0, 1], [7, 2]], { current: 0, next: 1 }));
    a.tapAt(LAUNCH_X, 100);
    a.unmount();
    const b = setup();
    expect(b.bubbles()).toBe(3);
    expect(b.stored().misses).toBe(1);
  });

  it('a new game starts with a fresh board', () => {
    const { bubbles } = setup(newGame());
    expect(bubbles()).toBeGreaterThan(20);
  });
});

describe('Bubble Shooter colors', () => {
  const t = themes(css, '.bb');
  const app = themes(appCss, ':root');
  it.each(['light', 'dark'] as const)('bubbles stand out from the board, and their marks from them, in %s mode', (mode) => {
    const c = t[mode];
    const a = app[mode];
    for (let k = 0; k < 6; k++) {
      expect(contrast(c[`bb-${k}`], a.board), `bb-${k}`).toBeGreaterThanOrEqual(3);
      expect(contrast(c[`bb-${k}`], c['bb-mark']), `bb-${k} mark`).toBeGreaterThanOrEqual(3);
    }
  });
});
