import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import css from './style.css?raw';
import appCss from '../../style.css?raw';
import { load, save } from '../../core/storage';
import { contrast, themes } from '../../test/contrast';
import { answerNewGame, makeContainer, pointer, setHidden, track } from '../../test/helpers';
import { KEY_STEP, mount } from './index';
import { CITY_X, CITY_Y, GROW, H, W, newGame, rocketsFor, shotsFor, startWave, type State } from './logic';

function setup(saved: State | null = null) {
  if (saved) save('missiles:state', saved);
  const container = makeContainer();
  const unmount = track(mount(container));
  const $ = <T extends Element = HTMLElement>(sel: string) => container.querySelector<T>(sel)!;
  const stored = () => load<State>('missiles:state', null as unknown as State);
  const status = () => $('[data-status]').textContent;
  // A 300 by 400 field at the top left of the page, so board units are pixels.
  $('[data-field]').getBoundingClientRect = () => ({ left: 0, top: 0, width: W, height: H, right: W, bottom: H, x: 0, y: 0, toJSON: () => ({}) });
  const board = () => $('[data-board]');
  const tapAt = (x: number, y: number) => pointer(board(), 'pointerdown', { x, y });
  const count = (sel: string) => container.querySelectorAll(sel).length;
  return { container, unmount, $, stored, status, board, tapAt, count };
}

/** A wave under way with nothing more to come, and the given things in the air. */
const playing = (extra: Partial<State> = {}): State => ({ ...startWave(newGame()), toCome: 0, ...extra });
/** A rocket about to land on city i. */
const landing = (i: number) => ({ x0: CITY_X[i], y0: 0, x: CITY_X[i], y: CITY_Y - 2, city: i });
/** A rocket high up, far from landing. */
const high = { x0: 150, y0: 0, x: 150, y: 10, city: 0 };

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  setHidden(false);
});

describe('Missile Defense screen', () => {
  it('shows six cities and waits for a tap to start the wave', () => {
    const { count, status, $, tapAt, stored } = setup();
    expect(count('[data-city]:not(.down)')).toBe(6);
    expect(status()).toBe(`Wave 1: ${rocketsFor(1)} rockets. Tap the board to begin.`);
    expect($<HTMLButtonElement>('[data-pause]').disabled).toBe(true);
    tapAt(150, 100);
    expect(stored()).toMatchObject({ phase: 'playing', shots: shotsFor(1) }); // the tap that starts doesn't shoot
    expect($('[data-shots]').textContent).toBe(String(shotsFor(1)));
    expect(status()).toBe('Wave 1: tap the sky to burst the rockets.');
    vi.advanceTimersByTime(3000);
    expect(count('.ms-rocket')).toBeGreaterThan(0);
  });

  it('a tap sends an interceptor that flies there and bursts', () => {
    const { tapAt, count, $ } = setup(playing({ rockets: [high] }));
    tapAt(150, 100); // carry on after coming back
    tapAt(100, 200);
    expect($('[data-shots]').textContent).toBe(String(shotsFor(1) - 1));
    expect(count('.ms-shot')).toBe(1);
    expect(count('.ms-target')).toBe(1);
    vi.advanceTimersByTime(600);
    expect(count('.ms-shot')).toBe(0);
    expect(count('.ms-blast')).toBe(1);
  });

  it('a burst destroys a rocket and scores', () => {
    const { tapAt, $, stored } = setup(playing({ blasts: [{ x: 150, y: 20, t: GROW }], rockets: [high, landing(5)], cities: [true, true, true, true, true, false] }));
    tapAt(10, 10);
    vi.advanceTimersByTime(100);
    expect($('[data-score]').textContent).toBe('25');
    expect($('[data-best]').textContent).toBe('25');
    expect(stored().score).toBe(25);
  });

  it('with no layout, a tap does nothing', () => {
    const { $, tapAt, stored } = setup();
    $('[data-field]').getBoundingClientRect = () => ({ left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON: () => ({}) });
    tapAt(100, 100);
    expect(stored()).toBeNull();
  });

  it('a hit city falls, and says how many are left', () => {
    const vibrate = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrate });
    const { tapAt, status, count } = setup(playing({ rockets: [landing(2), high] }));
    tapAt(150, 100);
    vi.advanceTimersByTime(300);
    expect(count('[data-city].down')).toBe(1);
    expect(status()).toBe('A city is hit! 5 left. Wave 1: tap the sky to burst the rockets.');
    expect(vibrate).toHaveBeenCalledWith(30);
    tapAt(100, 100); // a shot clears the note
    expect(status()).toBe('Wave 1: tap the sky to burst the rockets.');
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: undefined });
  });

  it('out of shots says to hold on, and taps do nothing', () => {
    const { tapAt, status, count } = setup(playing({ shots: 0, rockets: [high] }));
    tapAt(150, 100);
    expect(status()).toBe('Out of shots: hold on!');
    tapAt(100, 100);
    expect(count('.ms-shot')).toBe(0);
  });

  it('a cleared wave shows its bonus, and the next waits for a tap', () => {
    const { tapAt, status, stored } = setup(playing({ shots: 2 }));
    tapAt(150, 100);
    vi.advanceTimersByTime(100);
    expect(stored()).toMatchObject({ wave: 2, phase: 'ready' });
    expect(status()).toBe(`Wave 1 cleared: +610 bonus. Wave 2: ${rocketsFor(2)} rockets. Tap the board to begin.`);
    const third = setup(playing({ wave: 3, shots: 0, cities: [false, true, true, true, true, true] }));
    third.tapAt(150, 100);
    vi.advanceTimersByTime(100);
    expect(third.status()).toMatch(/^Wave 3 cleared: \+500 bonus, and a city rebuilt\. /);
  });

  it('losing the last city ends the game', () => {
    const { tapAt, status, container, stored, $ } = setup(playing({ score: 50, cities: [false, false, false, true, false, false], rockets: [landing(3)] }));
    tapAt(150, 100);
    vi.advanceTimersByTime(300);
    expect(stored().phase).toBe('over');
    expect(status()).toBe('Every city is gone. Score 50, on wave 1.');
    expect(container.querySelector('.overlay')!.textContent).toContain('Game over');
    tapAt(100, 100);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    $('[data-board]').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    expect(stored().phase).toBe('over');
    const again = container.querySelector<HTMLButtonElement>('.overlay button')!;
    pointer(again, 'pointerdown');
    again.click();
    expect(stored()).toMatchObject({ phase: 'ready', score: 0 });
  });

  it('Pause and Go, and the space bar, stop and start the wave', () => {
    const { $, tapAt, status, count } = setup();
    tapAt(150, 100);
    vi.advanceTimersByTime(2000);
    $('[data-pause]').click();
    expect(status()).toBe('Paused. Tap Go to carry on.');
    expect($('[data-pause]').textContent).toBe('Go');
    const sky = $('[data-sky]').innerHTML;
    vi.advanceTimersByTime(1000);
    expect($('[data-sky]').innerHTML).toBe(sky);
    tapAt(100, 100); // a tap carries on, without shooting
    expect(count('.ms-shot')).toBe(0);
    expect($('[data-pause]').textContent).toBe('Pause');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    expect($('[data-pause]').textContent).toBe('Go');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    expect($('[data-pause]').textContent).toBe('Pause');
  });

  it('space starts a waiting wave', () => {
    const { stored } = setup();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    expect(stored().phase).toBe('playing');
  });

  it('arrow keys move an aim, and Enter, or a keyboard click on the board, shoots there', () => {
    const { $, stored, count } = setup(playing({ rockets: [high] }));
    expect($('[data-aim]').hasAttribute('hidden')).toBe(true);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); // carries on after coming back
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    expect($('[data-aim]').hasAttribute('hidden')).toBe(false);
    expect($('[data-aim]').getAttribute('transform')).toBe(`translate(${W / 2 - KEY_STEP} ${H / 3 + KEY_STEP})`);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(stored().flying[0]).toMatchObject({ tx: W / 2 - KEY_STEP, ty: H / 3 + KEY_STEP });
    $('[data-board]').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    $('[data-board]').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })); // a finger's: the touch did it
    expect(count('.ms-shot')).toBe(2);
    // Enter on a button presses the button instead.
    $('[data-pause]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(count('.ms-shot')).toBe(2);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'x' }));
  });

  it('pauses by itself when the app is hidden, and when you leave', () => {
    const first = setup();
    first.tapAt(150, 100);
    vi.advanceTimersByTime(500);
    setHidden(true);
    expect(first.status()).toBe('Paused. Tap Go to carry on.');
    setHidden(false);
    first.unmount();
    const again = setup();
    expect(again.stored().phase).toBe('playing');
    expect(again.status()).toBe('Paused. Tap Go to carry on.');
  });

  it('changes speed from Settings, remembers it, and ignores a broken one', () => {
    const a = setup();
    expect(a.$('[data-speed="medium"]').getAttribute('aria-pressed')).toBe('true');
    a.$<HTMLButtonElement>('[data-speed="fast"]').click();
    expect(load('missiles:speed', '')).toBe('fast');
    a.unmount();
    const b = setup();
    expect(b.$('[data-speed="fast"]').getAttribute('aria-pressed')).toBe('true');
    b.unmount();
    save('missiles:speed', 'constructor');
    const c = setup();
    expect(c.$('[data-speed="medium"]').getAttribute('aria-pressed')).toBe('true');
  });

  it('New pauses and asks first in a game in progress', () => {
    const { $, tapAt, stored } = setup();
    tapAt(150, 100);
    $<HTMLButtonElement>('[data-new]').click();
    answerNewGame('keep');
    expect($('[data-pause]').textContent).toBe('Go');
    $<HTMLButtonElement>('[data-new]').click();
    answerNewGame('new');
    expect(stored().phase).toBe('ready');
  });

  it('starts a new game when the saved one is broken', () => {
    save('missiles:state', { wave: 'one' });
    const { count, $ } = setup();
    expect(count('[data-city]:not(.down)')).toBe(6);
    expect($('[data-score]').textContent).toBe('0');
  });
});

describe('Missile Defense colors', () => {
  const t = themes(css, '.ms');
  const app = themes(appCss, ':root');
  it.each(['light', 'dark'] as const)('rockets, shots, bursts, cities and the launcher stand out in %s mode', (mode) => {
    const c = t[mode];
    const a = app[mode];
    for (const name of ['ms-rocket', 'ms-shot', 'ms-blast', 'ms-city', 'ms-base', 'ms-ruin']) {
      expect(contrast(c[name], a.board), name).toBeGreaterThanOrEqual(3);
    }
  });
});
