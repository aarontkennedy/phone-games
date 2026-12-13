import { describe, expect, it } from 'vitest';
import css from './style.css?raw';
import appCss from '../../style.css?raw';
import { load, save } from '../../core/storage';
import { contrast, themes } from '../../test/contrast';
import { answerNewGame, makeContainer, track } from '../../test/helpers';
import { mount } from './index';
import { GUESSES, type State } from './logic';

function setup(saved: unknown = null) {
  if (saved) save('codebreaker:state', saved);
  const container = makeContainer();
  const unmount = track(mount(container));
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => container.querySelector<T>(sel)!;
  const $$ = <T extends HTMLElement = HTMLElement>(sel: string) => [...container.querySelectorAll<T>(sel)];
  const stored = () => load<State>('codebreaker:state', null as unknown as State);
  const status = () => $('[data-status]').textContent;
  const color = (c: number) => $(`[data-color="${c}"]`).click();
  const enter = (...code: number[]) => {
    for (const c of code) color(c);
    $('[data-guess]').click();
  };
  return { container, unmount, $, $$, stored, status, color, enter };
}

const at = (secret: number[], o: Partial<State> = {}): State => ({ secret, guesses: [], current: [null, null, null, null], ...o });

describe('Code Breaker screen', () => {
  it('fills a guess from the color keys, and shows its clue marks', () => {
    const { $, $$, status, color, stored } = setup(at([0, 1, 2, 3]));
    expect(status()).toBe('Tap colors to fill the 4 slots, then tap Guess. Find the code in 8 guesses.');
    expect($('[data-count]').textContent).toBe('1/8');
    expect($<HTMLButtonElement>('[data-guess]').disabled).toBe(true);
    expect($<HTMLButtonElement>('[data-erase]').disabled).toBe(true);
    expect($$('.cb-row')).toHaveLength(GUESSES);
    expect($('.cb-slot.next').getAttribute('aria-label')).toBe('Slot 1, empty');
    color(0);
    color(2);
    expect($('[data-slot="0"]').getAttribute('aria-label')).toBe('Slot 1, 1 red. Tap to clear');
    $('[data-slot="0"]').click(); // tap a filled slot to clear it
    expect(stored().current).toEqual([null, 2, null, null]);
    $('[data-erase]').click();
    expect(stored().current).toEqual([null, null, null, null]);
    for (const c of [0, 2, 4, 4]) color(c);
    expect($$<HTMLButtonElement>('[data-color]').every((b) => b.disabled)).toBe(true); // full
    $('[data-guess]').click();
    expect(status()).toBe('1 in the right place, 1 more a right color in the wrong place. 7 guesses left.');
    expect($('.cb-row').getAttribute('aria-label')).toBe('Guess 1: 1 red, 3 yellow, 5 blue, 5 blue. 1 in the right place, 1 more a right color in the wrong place.');
    expect($$('.cb-row')[0].querySelectorAll('.cb-mark.exact')).toHaveLength(1);
    expect($$('.cb-row')[0].querySelectorAll('.cb-mark.near')).toHaveLength(1);
    expect($('[data-count]').textContent).toBe('2/8');
    $('[data-board]').click(); // not on a slot
  });

  it('words every kind of clue', () => {
    const { enter, status } = setup(at([0, 1, 2, 3]));
    enter(4, 4, 5, 5);
    expect(status()).toBe('No right colors. 7 guesses left.');
    enter(3, 2, 1, 0);
    expect(status()).toBe('4 a right color in the wrong place. 6 guesses left.');
    enter(0, 1, 5, 5);
    expect(status()).toBe('2 in the right place. 5 guesses left.');
  });

  it('wins, keeps the fewest guesses as Best, and starts a new code', () => {
    const { $, enter, status } = setup(at([0, 1, 2, 3]));
    enter(5, 5, 5, 5);
    enter(0, 1, 2, 3);
    expect(status()).toBe('You found the code in 2 guesses!');
    expect($('.overlay h2').textContent).toBe('You found it!');
    expect($('[data-best]').textContent).toBe('2');
    expect($('[data-count]').textContent).toBe('2/8');
    expect($<HTMLButtonElement>('[data-hint]').disabled).toBe(true);
    $<HTMLButtonElement>('.overlay .btn').click();
    expect(status()).toMatch(/^Tap colors to fill/);
    document.body.replaceChildren();
    const lucky = setup(at([0, 1, 2, 3]));
    lucky.enter(0, 1, 2, 3);
    expect(lucky.status()).toBe('You found the code in 1 guess!');
    expect(load('codebreaker:best', null)).toBe(1);
  });

  it('shows the code when the guesses run out', () => {
    const { enter, status, $ } = setup(at([0, 1, 2, 3]));
    for (let i = 0; i < GUESSES - 1; i++) enter(5, 5, 5, 5);
    expect(status()).toBe('No right colors. 1 guess left.');
    enter(5, 5, 5, 5);
    expect(status()).toBe('Out of guesses. The code was 1 2 3 4.');
    expect($('.overlay h2').textContent).toBe('Out of guesses');
    expect($('[data-count]').textContent).toBe('8/8');
  });

  it('Hint fills the slots with the best guess, and says why', () => {
    const { $, status, stored } = setup(at([3, 4, 5, 0]));
    $('[data-hint]').click();
    expect(status()).toMatch(/^Hint: any code could be it\./);
    expect(stored().current).toEqual([0, 0, 1, 1]);
    $('[data-guess]').click();
    $('[data-hint]').click();
    expect(status()).toMatch(/^Hint: \d+ codes still fit your clues\./);
    document.body.replaceChildren();
    // Only one code left: Hint says so.
    const one = setup(at([0, 0, 0, 0]));
    one.enter(0, 0, 0, 1);
    one.enter(0, 0, 1, 0);
    one.enter(0, 1, 0, 0);
    one.$('[data-hint]').click();
    expect(one.status()).toBe('Hint: only one code fits your clues, and it’s in the slots. Tap Guess.');
  });

  it('asks before New partway through, and ignores a broken save', () => {
    const { $, enter, stored } = setup(at([0, 1, 2, 3]));
    enter(5, 5, 5, 5);
    $('[data-new]').click();
    answerNewGame();
    expect(stored().guesses).toEqual([]);
    document.body.replaceChildren();
    const broken = setup({ secret: 'x' });
    broken.unmount();
    expect(broken.stored().secret).toHaveLength(4);
  });
});

describe('Code Breaker colors', () => {
  const app = themes(appCss, ':root');
  const pegs = [...css.matchAll(/\.cb-(\d) {\s*background: (#[0-9a-f]{6});\s*color: (#[0-9a-f]{6});/g)].map(([, n, bg, ink]) => [n, bg, ink]);
  it('has six peg colors', () => expect(pegs).toHaveLength(6));
  it.each(pegs)('peg %s’s number is readable on it (3:1, large bold)', (_n, bg, ink) => {
    expect(contrast(ink, bg)).toBeGreaterThanOrEqual(3);
  });
  it.each([
    ['light', app.light],
    ['dark', app.dark],
  ])('peg rims, clue marks and empty slots show on the board in the %s theme (3:1)', (_n, a) => {
    expect(contrast(a.text, a.board)).toBeGreaterThanOrEqual(3);
    expect(contrast(a.muted, a.board)).toBeGreaterThanOrEqual(3);
    expect(contrast(a.highlight, a.board)).toBeGreaterThanOrEqual(3);
  });
});
