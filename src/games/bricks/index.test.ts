import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import css from './style.css?raw';
import appCss from '../../style.css?raw';
import { load, save } from '../../core/storage';
import { contrast, themes } from '../../test/contrast';
import { answerNewGame, makeContainer, pointer, setHidden, track } from '../../test/helpers';
import { PADDLE_SPEED, mount } from './index';
import { BALLS, COLS, H, PADDLE_Y, ROWS, W, brickBox, newGame, type State } from './logic';

function setup(saved: State | null = null) {
  if (saved) save('bricks:state', saved);
  const container = makeContainer();
  const unmount = track(mount(container));
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => container.querySelector<T>(sel)!;
  const stored = () => load<State>('bricks:state', null as unknown as State);
  const status = () => $('[data-status]').textContent;
  // A 300 by 400 field at the top left of the page, so board units are pixels.
  $('.br-field').getBoundingClientRect = () => ({ left: 0, top: 0, width: W, height: H, right: W, bottom: H, x: 0, y: 0, toJSON: () => ({}) });
  const board = () => $('[data-board]');
  const tapBoard = () => {
    pointer(board(), 'pointerdown', { x: 150, y: 200 });
    pointer(board(), 'pointerup', { x: 150, y: 200 });
  };
  const ballTop = () => parseFloat($('[data-ball]').style.top);
  return { container, unmount, $, stored, status, board, tapBoard, ballTop };
}

/** The ball in flight at (x, y) heading (dx, dy), with only the given bricks standing. */
function flying(x: number, y: number, dx: number, dy: number, standing: number[] = [0], extra: Partial<State> = {}): State {
  const len = Math.hypot(dx, dy);
  const bricks = Array<boolean>(ROWS * COLS).fill(false);
  for (const i of standing) bricks[i] = true;
  return { ...newGame(), bricks, launched: true, ball: { x, y, dx: dx / len, dy: dy / len }, ...extra };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  setHidden(false);
});

describe('Bricks screen', () => {
  it('shows the wall, the paddle and the ball, waiting for a tap', () => {
    const { container, status, $, ballTop } = setup();
    expect(container.querySelectorAll('[data-brick]:not([hidden])')).toHaveLength(ROWS * COLS);
    expect($('[data-balls]').textContent).toBe(String(BALLS));
    expect(status()).toBe('Level 1: tap the board to launch the ball. Drag to move the paddle.');
    expect($<HTMLButtonElement>('[data-pause]').disabled).toBe(true);
    const before = ballTop();
    vi.advanceTimersByTime(1000);
    expect(ballTop()).toBe(before);
  });

  it('a tap launches the ball, which then moves on its own', () => {
    const { tapBoard, status, ballTop, stored, $ } = setup();
    const before = ballTop();
    tapBoard();
    expect(stored().launched).toBe(true);
    expect(status()).toBe('Level 1: keep the ball up and break every brick.');
    expect($('[data-pause]').textContent).toBe('Pause');
    vi.advanceTimersByTime(300);
    expect(ballTop()).toBeLessThan(before);
  });

  it('a keyboard click on the board launches too, but not a click from a finger', () => {
    const { board, stored } = setup();
    board().dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(stored()).toBeNull(); // nothing happened, so nothing to save
    board().dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    expect(stored().launched).toBe(true);
  });

  it('dragging moves the paddle under your finger, carrying the waiting ball', () => {
    const { board, stored, $ } = setup();
    pointer(board(), 'pointerdown', { x: 150, y: 300 });
    pointer(board(), 'pointermove', { x: 155, y: 300 }); // a wobble
    pointer(board(), 'pointermove', { x: 60, y: 300, id: 2 }); // another finger
    expect(parseFloat($('[data-paddle]').style.left)).toBeCloseTo(((150 - 32) / W) * 100);
    pointer(board(), 'pointermove', { x: 60, y: 300 });
    expect(parseFloat($('[data-paddle]').style.left)).toBeCloseTo(((60 - 32) / W) * 100);
    pointer(board(), 'pointerup', { x: 60, y: 300, id: 2 });
    pointer(board(), 'pointerup', { x: 60, y: 300 });
    expect(stored().paddle).toBe(60);
    expect(stored().ball.x).toBe(60);
    expect(stored().launched).toBe(false); // a drag isn't a tap
    pointer(board(), 'pointerdown', { x: 60, y: 300 });
    pointer(board(), 'pointercancel');
    pointer(board(), 'pointerup', { x: 60, y: 300 });
    expect(stored().launched).toBe(false);
  });

  it('with no layout, a drag leaves the paddle where it is', () => {
    const { board, $, stored } = setup();
    $('.br-field').getBoundingClientRect = () => ({ left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON: () => ({}) });
    pointer(board(), 'pointerdown', { x: 100, y: 300 });
    pointer(board(), 'pointermove', { x: 10, y: 300 });
    pointer(board(), 'pointerup', { x: 10, y: 300 });
    expect(stored().paddle).toBe(W / 2);
  });

  it('holding an arrow button, or key, moves the paddle', () => {
    const { $, stored } = setup();
    pointer($('[data-hold="left"]'), 'pointerdown');
    vi.advanceTimersByTime(500);
    pointer($('[data-hold="left"]'), 'pointerup');
    const moved = W / 2 - stored().paddle;
    expect(moved).toBeGreaterThan(PADDLE_SPEED * 0.3);
    expect(moved).toBeLessThan(PADDLE_SPEED * 0.6);
    const at = stored().paddle;
    vi.advanceTimersByTime(500);
    expect(stored().paddle).toBe(at); // let go: it stops
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    vi.advanceTimersByTime(300);
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowLeft' })); // not the key held
    vi.advanceTimersByTime(100);
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowRight' }));
    expect(stored().paddle).toBeGreaterThan(at + PADDLE_SPEED * 0.3);
    pointer($('[data-pause]'), 'pointerdown'); // not an arrow
    pointer($('[data-pause]'), 'pointerleave');
  });

  it('Pause and Go, and the space bar, stop and start the ball', () => {
    const { $, tapBoard, ballTop, status } = setup();
    tapBoard();
    vi.advanceTimersByTime(100);
    $('[data-pause]').click();
    expect(status()).toBe('Paused. Tap Go to carry on.');
    expect($('[data-pause]').textContent).toBe('Go');
    const stopped = ballTop();
    vi.advanceTimersByTime(500);
    expect(ballTop()).toBe(stopped);
    pointer($('[data-hold="left"]'), 'pointerdown'); // paused: the paddle stays too
    tapBoard(); // a tap carries on
    expect($('[data-pause]').textContent).toBe('Pause');
    vi.advanceTimersByTime(100);
    expect(ballTop()).not.toBe(stopped);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    expect($('[data-pause]').textContent).toBe('Go');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    expect($('[data-pause]').textContent).toBe('Pause');
  });

  it('space launches a waiting ball', () => {
    const { stored } = setup();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    expect(stored().launched).toBe(true);
  });

  it('breaks bricks and scores', () => {
    const [l, , r, b] = brickBox(10);
    const { stored, $, tapBoard } = setup(flying((l + r) / 2, b + 30, 0, -1, [10, 0]));
    tapBoard(); // carry on
    vi.advanceTimersByTime(200);
    expect(stored().bricks[10]).toBe(false);
    expect($('[data-brick="10"]').hidden).toBe(true);
    expect($('[data-score]').textContent).toBe('10');
    expect($('[data-best]').textContent).toBe('10');
  });

  it('a missed ball says so, and the last one ends the game', () => {
    const { stored, status, tapBoard, unmount } = setup(flying(20, H - 30, 0, 1, [0], { paddle: 250 }));
    expect(status()).toBe('Paused. Tap Go to carry on.'); // a ball in flight comes back paused
    tapBoard();
    vi.advanceTimersByTime(300);
    expect(stored().balls).toBe(BALLS - 1);
    expect(status()).toBe('Missed! 2 balls left. Level 1: tap the board to launch the ball. Drag to move the paddle.');
    unmount();
    const last = setup(flying(20, H - 30, 0, 1, [0], { paddle: 250, balls: 1, score: 40 }));
    last.tapBoard();
    vi.advanceTimersByTime(300);
    expect(last.stored().over).toBe(true);
    expect(last.status()).toBe('Out of balls. Score 40, on level 1.');
    expect(last.container.querySelector('.overlay')!.textContent).toContain('Game over');
    last.tapBoard();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    expect(last.stored().over).toBe(true);
    const overlayButton = last.container.querySelector<HTMLButtonElement>('.overlay button')!;
    pointer(overlayButton, 'pointerdown');
    pointer(overlayButton, 'pointerup');
    overlayButton.click();
    expect(last.stored().balls).toBe(BALLS);
    expect(last.stored().launched).toBe(false); // Play again doesn't launch the ball too
  });

  it('one ball left says so in the singular', () => {
    const { stored, status, tapBoard } = setup(flying(20, H - 30, 0, 1, [0], { paddle: 250, balls: 2 }));
    tapBoard();
    vi.advanceTimersByTime(300);
    expect(stored().balls).toBe(1);
    expect(status()).toMatch(/^Missed! 1 ball left\./);
  });

  it('breaking the last brick goes on to the next level', () => {
    const [l, , r, b] = brickBox(3);
    const { stored, status, tapBoard } = setup(flying((l + r) / 2, b + 30, 0, -1, [3]));
    tapBoard();
    vi.advanceTimersByTime(200);
    expect(stored().level).toBe(2);
    expect(status()).toMatch(/^Every brick broken! Level 2: tap the board/);
  });

  it('pauses by itself when the app is hidden, and when you leave', () => {
    const first = setup();
    first.tapBoard();
    vi.advanceTimersByTime(100);
    setHidden(true);
    const at = first.ballTop();
    vi.advanceTimersByTime(500);
    expect(first.ballTop()).toBe(at);
    expect(first.status()).toBe('Paused. Tap Go to carry on.');
    setHidden(false);
    first.unmount();
    const again = setup();
    expect(again.stored().launched).toBe(true);
    expect(again.status()).toBe('Paused. Tap Go to carry on.');
  });

  it('a hidden app with the ball waiting just stops the paddle', () => {
    const { $ } = setup();
    const paddle = () => $('[data-paddle]').style.left;
    pointer($('[data-hold="right"]'), 'pointerdown');
    vi.advanceTimersByTime(100);
    setHidden(true);
    const at = paddle();
    vi.advanceTimersByTime(500);
    expect(paddle()).toBe(at);
    expect(parseFloat(at)).toBeGreaterThan(((150 - 32) / W) * 100);
  });

  it('changes speed from Settings', () => {
    const { $ } = setup();
    expect($('[data-speed="medium"]').getAttribute('aria-pressed')).toBe('true');
    $('[data-speed="fast"]').click();
    expect(load('bricks:speed', '')).toBe('fast');
    expect($('[data-speed="fast"]').getAttribute('aria-pressed')).toBe('true');
  });

  it('remembers the speed, and ignores a broken one', () => {
    save('bricks:speed', 'slow');
    const a = setup();
    expect(a.$('[data-speed="slow"]').getAttribute('aria-pressed')).toBe('true');
    a.unmount();
    save('bricks:speed', 'toString');
    const b = setup();
    expect(b.$('[data-speed="medium"]').getAttribute('aria-pressed')).toBe('true');
  });

  it('New pauses and asks first in a game in progress', () => {
    const { $, tapBoard, stored, ballTop } = setup();
    tapBoard();
    $('[data-new]').click();
    answerNewGame('keep');
    const at = ballTop();
    vi.advanceTimersByTime(300);
    expect(ballTop()).toBe(at);
    $('[data-new]').click();
    answerNewGame('new');
    expect(stored().launched).toBe(false);
    expect(stored().ball.y).toBe(PADDLE_Y - 6);
  });

  it('starts a new game when the saved one is broken, and vibrates on a miss where phones can', () => {
    const vibrate = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrate });
    save('bricks:state', { level: 'one' });
    const a = setup();
    expect(a.$('[data-balls]').textContent).toBe('3');
    a.unmount();
    const b = setup(flying(20, H - 30, 0, 1, [0], { paddle: 250 }));
    b.tapBoard();
    vi.advanceTimersByTime(300);
    expect(vibrate).toHaveBeenCalledWith(15);
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: undefined });
  });
});

describe('Bricks colors', () => {
  const t = themes(css, '.br');
  const app = themes(appCss, ':root');
  it.each(['light', 'dark'] as const)('bricks, ball and paddle stand out in %s mode', (mode) => {
    const c = t[mode];
    const a = app[mode];
    for (let r = 0; r < 6; r++) expect(contrast(c[`br-${r}`], a.board), `br-${r}`).toBeGreaterThanOrEqual(3);
    expect(contrast(c['br-ball'], a.board)).toBeGreaterThanOrEqual(3);
    expect(contrast(c['br-paddle'], a.board)).toBeGreaterThanOrEqual(3);
  });
});
