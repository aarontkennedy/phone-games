import { describe, expect, it } from 'vitest';
import appCss from '../../style.css?raw';
import css from './style.css?raw';
import { load, save } from '../../core/storage';
import { contrast, themes } from '../../test/contrast';
import { answerNewGame, makeContainer, press, track } from '../../test/helpers';
import { mount } from './index';
import { SIZE, type State } from './logic';
import { tiny } from './test-fixtures';

function setup(saved: unknown = null) {
  if (saved) save('codeword:state', saved);
  const container = makeContainer();
  const unmount = track(mount(container));
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => container.querySelector<T>(sel)!;
  const $$ = <T extends HTMLElement = HTMLElement>(sel: string) => [...container.querySelectorAll<T>(sel)];
  const stored = () => load<State>('codeword:state', null as unknown as State);
  const status = () => $('[data-status]').textContent;
  const cell = (i: number) => $(`[data-cell="${i}"]`);
  const key = (l: string) => $(`[data-letter="${l}"]`).click();
  return { container, unmount, $, $$, stored, status, cell, key };
}

describe('Codeword screen', () => {
  it('shows numbers and given letters, and puts a typed letter on the picked number', () => {
    const { $, $$, status, cell, key, stored } = setup(tiny());
    expect($$('.cw-cell')).toHaveLength(5);
    expect($$('.cw-block')).toHaveLength(SIZE * SIZE - 5);
    expect(cell(0).textContent).toBe('3');
    expect(cell(1).textContent).toBe('A');
    expect(cell(1).getAttribute('aria-label')).toBe('Row 1, column 2, number 1, A, given');
    expect($('[data-left]').textContent).toBe('3');
    expect(status()).toMatch(/^Each number stands for one letter\./);
    key('c');
    expect(status()).toBe('Tap a square first, to pick its number.');
    cell(0).click();
    expect(status()).toBe('Now type the letter you think 3 stands for.');
    expect(cell(0).classList.contains('picked')).toBe(true);
    key('c');
    expect(stored().guesses[3]).toBe('c');
    expect(cell(0).textContent).toBe('C');
    expect(cell(0).getAttribute('aria-label')).toBe('Row 1, column 1, number 3, C');
    expect($('[data-letter="c"]').getAttribute('aria-label')).toBe('C, on 3');
    expect($('[data-left]').textContent).toBe('2');
    $('[data-erase]').click();
    expect(stored().guesses[3]).toBe('');
    $('[data-board]').click(); // not on a square
  });

  it('shades every square with the picked number, and says when it’s given', () => {
    const { cell, status, key } = setup(tiny());
    cell(SIZE).click();
    expect(cell(1).classList.contains('same')).toBe(true);
    expect(status()).toBe('1 is A: that one’s given.');
    key('z');
    expect(status()).toBe('1 is given: it’s A.');
    cell(0).click();
    key('a');
    expect(status()).toBe('A is given to another number.');
  });

  it('says when every number has a letter but the words aren’t real yet, and celebrates a solve', () => {
    const { $, cell, key, status } = setup(tiny());
    cell(0).click();
    key('c');
    cell(2).click();
    key('t');
    cell(2 * SIZE).click();
    key('x');
    expect(status()).toBe('Every number has a letter, but some words aren’t real words yet. Change a letter.');
    key('r');
    expect(status()).toBe('Every word is spelled out. Puzzles solved: 1.');
    expect($('.overlay h2').textContent).toBe('Solved!');
    expect(load('codeword:solved', 0)).toBe(1);
    cell(0).click(); // finished: no picking
    expect(cell(0).classList.contains('picked')).toBe(false);
    $<HTMLButtonElement>('.overlay .btn').click();
    expect($('[data-left]').textContent).not.toBe('0');
  });

  it('Hint gives a letter', () => {
    const { $, cell, status, stored } = setup(tiny());
    cell(2).click();
    $('[data-hint]').click();
    expect(status()).toBe('Hint: 20 is T.');
    expect(stored().given).toContain(20);
  });

  it('takes a keyboard too', () => {
    const { cell, stored } = setup(tiny());
    cell(0).click();
    press('c');
    expect(stored().guesses[3]).toBe('c');
    press('Backspace');
    expect(stored().guesses[3]).toBe('');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', metaKey: true }));
    expect(stored().guesses[3]).toBe('');
  });

  it('asks before New once you’ve put letters on, and ignores a broken save', () => {
    const { $, stored } = setup(tiny());
    $('[data-new]').click(); // nothing done yet: no need to ask
    expect(stored().numbers).not.toEqual(tiny().numbers);
    document.body.replaceChildren();
    const busy = setup(tiny());
    busy.cell(0).click();
    busy.key('c');
    busy.$('[data-new]').click();
    answerNewGame();
    expect(busy.stored().numbers).not.toEqual(tiny().numbers);
    document.body.replaceChildren();
    const broken = setup({ numbers: 'x' });
    broken.unmount();
    expect(broken.stored().numbers).toHaveLength(SIZE * SIZE);
  });
});

describe('Codeword colors', () => {
  const t = themes(css, '.cw');
  const app = themes(appCss, ':root');
  it.each([
    ['light', t.light, app.light],
    ['dark', t.dark, app.dark],
  ])('numbers and letters are readable in the %s theme (4.5:1)', (_n, c, a) => {
    for (const bg of [a.surface, c['cw-same']]) {
      expect(contrast(a.muted, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(a.text, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c['cw-mine'], bg)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(c['cw-block'], a.surface)).toBeGreaterThanOrEqual(3); // black squares
    expect(contrast(a.muted, a['surface-2'])).toBeGreaterThanOrEqual(4.5); // used keys
  });
});
