import { describe, expect, it } from 'vitest';
import appCss from '../../style.css?raw';
import css from './style.css?raw';
import { load, save } from '../../core/storage';
import { contrast, themes } from '../../test/contrast';
import { answerNewGame, makeContainer, press, track } from '../../test/helpers';
import { mount } from './index';
import { GUESSES, type State } from './logic';

function setup(saved: unknown = null) {
  if (saved) save('fiveletters:state', saved);
  const container = makeContainer();
  const unmount = track(mount(container));
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => container.querySelector<T>(sel)!;
  const $$ = <T extends HTMLElement = HTMLElement>(sel: string) => [...container.querySelectorAll<T>(sel)];
  const stored = () => load<State>('fiveletters:state', null as unknown as State);
  const status = () => $('[data-status]').textContent;
  /** Taps the keys for a word, then Enter. */
  const enter = (word: string) => {
    for (const l of word) $(`[data-letter="${l}"]`).click();
    $('[data-enter]').click();
  };
  return { container, unmount, $, $$, stored, status, enter };
}

const at = (answer: string, o: Partial<State> = {}): State => ({ answer, guesses: [], current: '', stats: { won: 0, played: 0, streak: 0 }, ...o });

describe('Five Letters screen', () => {
  it('types with the keys, and marks a guess on its tiles and the keys', () => {
    const { $, $$, status, enter, stored } = setup(at('crane'));
    expect(status()).toBe('Guess the hidden 5-letter word in 6 tries. Type a word and tap Enter.');
    expect($$('.fl-row')).toHaveLength(GUESSES);
    $('[data-letter="s"]').click();
    expect($('.fl-row.current').getAttribute('aria-label')).toBe('Your guess: S');
    $('[data-erase]').click();
    expect(stored().current).toBe('');
    expect($('.fl-row.current').getAttribute('aria-label')).toBe('Your guess: empty');
    enter('nacre');
    expect(status()).toBe('5 guesses left.');
    expect($('.fl-row').getAttribute('aria-label')).toBe('Guess 1: N in the word, somewhere else, A in the word, somewhere else, C in the word, somewhere else, R in the word, somewhere else, E in the right place.');
    expect($$('.fl-row')[0].querySelectorAll('.fl-tile.near')).toHaveLength(4);
    expect($('[data-letter="e"]').classList.contains('right')).toBe(true);
    expect($('[data-letter="n"]').getAttribute('aria-label')).toBe('N, in the word, somewhere else');
    enter('fluid');
    expect($('[data-letter="f"]').classList.contains('out')).toBe(true);
    expect(status()).toBe('4 guesses left.');
  });

  it('says why a guess can’t be made', () => {
    const { $, status, enter } = setup(at('crane'));
    $('[data-letter="c"]').click();
    $('[data-enter]').click();
    expect(status()).toBe('Type 5 letters.');
    for (const l of 'xxx') $(`[data-letter="${l}"]`).click();
    enter('x');
    expect(status()).toBe('CXXXX isn’t in the word list.');
  });

  it('wins, counts the streak, and goes on to the next word', () => {
    const { $, status, enter, stored } = setup(at('crane'));
    enter('crane');
    expect(status()).toBe('You found CRANE in 1 guess!');
    expect($('[data-won]').textContent).toBe('1');
    expect($('[data-streak]').textContent).toBe('1');
    expect($('[data-letter="a"]')).toBeNull(); // the keys give way to Next word
    $('[data-next]').click();
    expect(stored().guesses).toEqual([]);
    expect(stored().stats.won).toBe(1);
    expect(status()).toMatch(/^Guess the hidden/);
  });

  it('shows the word when the guesses run out', () => {
    const { status, enter } = setup(at('crane'));
    for (let i = 0; i < GUESSES - 1; i++) enter('slate');
    expect(status()).toBe('1 guess left.');
    enter('slate');
    expect(status()).toBe('Out of guesses. The word was CRANE.');
  });

  it('Hint types the guess that narrows the words down most, and says why', () => {
    const { $, status, stored } = setup(at('crane'));
    $('[data-hint]').click();
    expect(status()).toMatch(/^Hint: any of \d+ words could be it\. [A-Z]{5} is a strong start\./);
    expect(stored().current).toHaveLength(5);
    $('[data-enter]').click();
    $('[data-hint]').click();
    expect(status()).toMatch(/^Hint: (\d+ everyday words fit your marks|only one everyday word fits your marks)/);
    document.body.replaceChildren();
    // Only one everyday word fits after NACRE: the hidden CRANE.
    const one = setup(at('crane'));
    one.enter('nacre');
    one.$('[data-hint]').click();
    expect(one.status()).toBe('Hint: only one everyday word fits your marks: CRANE. Tap Enter.');
  });

  it('takes a keyboard too, but not while a dialog is open or with a key held', () => {
    const { stored, status } = setup(at('crane'));
    for (const k of ['c', 'r', 'a', 'n', 'x']) press(k);
    press('Backspace');
    expect(stored().current).toBe('cran');
    press('e');
    press('Enter');
    expect(status()).toMatch(/^You found CRANE/);
    document.body.replaceChildren();
    const held = setup(at('crane'));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', metaKey: true }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', metaKey: true }));
    expect(held.stored().current).toBe('');
    // Enter on a focused button is that button's own press.
    held.$('[data-letter="c"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(held.status()).toMatch(/^Guess the hidden/);
  });

  it('asks before New partway through, and ignores a broken save', () => {
    const { $, enter, stored } = setup(at('crane'));
    enter('slate');
    $('[data-new]').click();
    answerNewGame();
    expect(stored().guesses).toEqual([]);
    document.body.replaceChildren();
    const broken = setup({ answer: 'x' });
    broken.unmount();
    expect(broken.stored().guesses).toEqual([]);
  });
});

describe('Five Letters colors', () => {
  const t = themes(css, '.fl');
  const app = themes(appCss, ':root');
  it.each([
    ['light', t.light, app.light],
    ['dark', t.dark, app.dark],
  ])('marks and letters are readable in the %s theme', (_n, c, a) => {
    expect(contrast(a['on-accent'], a.accent)).toBeGreaterThanOrEqual(4.5); // right place
    expect(contrast(a.text, a.surface)).toBeGreaterThanOrEqual(4.5); // somewhere else, and typing
    expect(contrast(a.highlight, a.surface)).toBeGreaterThanOrEqual(3); // its dashed outline
    expect(contrast(a.muted, a['surface-2'])).toBeGreaterThanOrEqual(4.5); // not in the word
    expect(contrast(c['fl-edge'], a.surface)).toBeGreaterThanOrEqual(3); // empty tiles' edges
  });
});
