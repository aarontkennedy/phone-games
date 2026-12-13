import { describe, expect, it } from 'vitest';
import css from './style.css?raw';
import appCss from '../../style.css?raw';
import { load, save } from '../../core/storage';
import { contrast, themes } from '../../test/contrast';
import { answerNewGame, makeContainer, track } from '../../test/helpers';
import { mount } from './index';
import { SIZE, solve, switched, type State } from './logic';

function setup(saved: unknown = null) {
  if (saved) save('lights:state', saved);
  const container = makeContainer();
  const unmount = track(mount(container));
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => container.querySelector<T>(sel)!;
  const stored = () => load<State>('lights:state', null as unknown as State);
  const status = () => $('[data-status]').textContent;
  const light = (i: number) => $(`[data-cell="${i}"]`);
  const lit = () => [...container.querySelectorAll<HTMLElement>('.lt-light.on')].map((e) => Number(e.dataset.cell));
  return { container, unmount, $, stored, status, light, lit };
}

/** A puzzle made by tapping these cells on an all-off grid. */
function puzzle(...cells: number[]): State {
  const lights = Array<boolean>(SIZE * SIZE).fill(false);
  for (const c of cells) for (const i of switched(c)) lights[i] = !lights[i];
  return { lights, start: lights.slice(), moves: 0, fewest: solve(lights)!.length };
}

describe('Lights screen', () => {
  it('shows the lights, and a tap switches a light and its neighbors', () => {
    const { container, $, status, light, lit, stored } = setup(puzzle(12, 0));
    expect(container.querySelectorAll('.lt-light')).toHaveLength(25);
    expect(lit().sort((a, b) => a - b)).toEqual([0, 1, 5, 7, 11, 12, 13, 17]);
    expect(light(12).getAttribute('aria-label')).toBe('Light on, row 3, column 3');
    expect($('[data-fewest]').textContent).toBe('2');
    expect(status()).toBe('Tap a light to switch it and the lights beside it. Turn them all off. 8 lights on.');
    light(12).click();
    expect(lit().sort((a, b) => a - b)).toEqual([0, 1, 5]);
    expect($('[data-moves]').textContent).toBe('1');
    expect(stored().moves).toBe(1);
    expect(status()).toBe('3 lights on.');
    $('[data-board]').click(); // not on a light
    expect(stored().moves).toBe(1);
  });

  it('Undo takes back a tap, and Restart starts the puzzle over', () => {
    const { $, light, lit, stored } = setup(puzzle(6, 18));
    expect($<HTMLButtonElement>('[data-undo]').disabled).toBe(true);
    expect($<HTMLButtonElement>('[data-restart]').disabled).toBe(true);
    const before = lit();
    light(0).click();
    light(24).click();
    $('[data-undo]').click();
    expect(stored().moves).toBe(1);
    $('[data-restart]').click();
    expect(lit()).toEqual(before);
    expect(stored().moves).toBe(0);
    $('[data-undo]').click(); // Restart can be undone too
    expect(stored().moves).toBe(1);
  });

  it('Hint outlines a light on the shortest way to all off', () => {
    const { $, container, status, light } = setup(puzzle(6));
    $('[data-hint]').click();
    expect(status()).toMatch(/^Hint: tap the outlined light\./);
    const hinted = container.querySelector<HTMLElement>('.lt-light.hint')!;
    expect(hinted.dataset.cell).toBe('6');
    expect(hinted.getAttribute('aria-label')).toMatch(/, hint$/);
    light(6).click();
    expect(container.querySelector('.lt-light.hint')).toBeNull();
  });

  it('celebrates all off, perfect in the fewest taps, and counts puzzles solved', () => {
    const { $, status, light } = setup(puzzle(6, 18));
    light(6).click();
    light(18).click();
    expect(status()).toBe('Every light is off, in the fewest taps possible. Puzzles solved: 1.');
    expect($('.overlay h2').textContent).toBe('Perfect!');
    expect($<HTMLButtonElement>('[data-hint]').disabled).toBe(true);
    expect(load('lights:solved', 0)).toBe(1);
    $<HTMLButtonElement>('.overlay .btn').click();
    expect(status()).toMatch(/^Tap a light to switch it/);
    document.body.replaceChildren();
    const slow = setup(puzzle(6));
    slow.light(0).click();
    slow.light(0).click();
    slow.light(6).click();
    expect(slow.status()).toBe('Every light is off, in 3 taps (the fewest is 1). Puzzles solved: 2.');
    expect(slow.$('.overlay h2').textContent).toBe('All off!');
  });

  it('asks before New partway through, and ignores a broken save', () => {
    const { $, light, stored } = setup(puzzle(6, 18));
    light(0).click();
    $('[data-new]').click();
    answerNewGame();
    expect(stored().moves).toBe(0);
    expect(stored().fewest).toBeGreaterThanOrEqual(7);
    document.body.replaceChildren();
    const broken = setup({ lights: 'x' });
    broken.unmount();
    expect(broken.stored().lights).toHaveLength(25);
  });
});

describe('Lights colors', () => {
  const t = themes(css, '.lt');
  const app = themes(appCss, ':root');
  it.each([
    ['light', t.light, app.light],
    ['dark', t.dark, app.dark],
  ])('the bulb stands out on a light that’s on, and on and off differ, in the %s theme (3:1)', (_n, c, a) => {
    expect(contrast(c['lt-bulb'], c['lt-on'])).toBeGreaterThanOrEqual(3);
    expect(contrast(c['lt-on'], c['lt-off'])).toBeGreaterThanOrEqual(3);
    // Off lights' edges show against the board, and so does Hint's outline.
    expect(contrast(c['lt-edge'], a.board)).toBeGreaterThanOrEqual(3);
    expect(contrast(a.highlight, a.board)).toBeGreaterThanOrEqual(3);
  });
});
