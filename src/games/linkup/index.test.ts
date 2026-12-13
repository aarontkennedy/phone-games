import { describe, expect, it } from 'vitest';
import css from './style.css?raw';
import appCss from '../../style.css?raw';
import { load, save } from '../../core/storage';
import { contrast, themes } from '../../test/contrast';
import { answerNewGame, makeContainer, pointer, tap, track } from '../../test/helpers';
import { mount } from './index';
import type { State } from './logic';
import { puzzle, solvedLines } from './test-fixtures';

function setup(saved: unknown = null) {
  if (saved) save('linkup:state', saved);
  const container = makeContainer();
  const unmount = track(mount(container));
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => container.querySelector<T>(sel)!;
  const stored = () => load<State>('linkup:state', null as unknown as State);
  const status = () => $('[data-status]').textContent;
  const cell = (i: number) => $(`[data-cell="${i}"]`);
  /** Taps squares one at a time. */
  const taps = (...cells: number[]) => cells.forEach((i) => tap(cell(i)));
  /** Presses on the first square and drags through the rest. */
  const drag = (...cells: number[]) => {
    pointer(cell(cells[0]), 'pointerdown');
    for (const i of cells.slice(1)) pointer(cell(i), 'pointermove');
    pointer(cell(cells.at(-1)!), 'pointerup');
  };
  return { container, unmount, $, stored, status, cell, taps, drag };
}

describe('Link Up screen', () => {
  it('shows the numbers, and draws a line by tapping square by square', () => {
    const { container, $, status, cell, taps, stored } = setup(puzzle());
    expect(container.querySelectorAll('.nl-cell')).toHaveLength(25);
    expect(container.querySelectorAll('.nl-end')).toHaveLength(10);
    expect(cell(0).getAttribute('aria-label')).toBe('Row 1, column 1, number 1');
    expect(status()).toMatch(/^Join each pair of matching numbers/);
    expect($('[data-joined]').textContent).toBe('0/5');
    taps(0);
    expect(status()).toBe('Drag, or tap the squares next to the end, to draw the line for 1.');
    expect(cell(0).classList.contains('tail')).toBe(true);
    taps(5, 6);
    expect(stored().paths[0]).toEqual([0, 5, 6]);
    expect(cell(6).getAttribute('aria-label')).toBe('Row 2, column 2, line 1');
    expect(container.querySelectorAll('.nl-line')).toHaveLength(1);
    taps(1, 2);
    expect($('[data-joined]').textContent).toBe('1/5');
    expect(container.querySelector('.tail')).toBeNull(); // joined: nothing being drawn
  });

  it('draws by dragging, a square at a time along a row even when the finger skips', () => {
    const { stored, drag } = setup(puzzle());
    drag(10, 11, 14); // 12 and 13 skipped
    expect(stored().paths[2]).toEqual([10, 11, 12, 13, 14]);
    drag(15, 16, 22); // not in line: waits for a neighbor
    expect(stored().paths[3]).toEqual([15, 16]);
    drag(16, 15); // back over the line rubs it out
    expect(stored().paths[3]).toEqual([15]);
  });

  it('says what went wrong with a stray tap', () => {
    const { status, taps } = setup(puzzle());
    taps(12);
    expect(status()).toBe('Start from a number, or the end of a line.');
    taps(10, 18);
    expect(status()).toBe('That square isn’t next to the end of the line for 3.');
  });

  it('tapping next to the end of the line being drawn cuts through another line', () => {
    const { stored, taps } = setup(puzzle());
    taps(10, 11, 12);
    taps(15, 16, 11);
    expect(stored().paths[2]).toEqual([10]);
    expect(stored().paths[3]).toEqual([15, 16, 11]);
  });

  it('says when every pair is joined but squares are empty, and celebrates a solve', () => {
    const lines = solvedLines();
    lines[0] = [0, 1];
    const { $, status, taps } = setup(puzzle(lines));
    taps(1, 2);
    expect(status()).toBe('Every pair is joined, but some squares are empty. Every square must be filled.');
    taps(0, 5, 6, 1, 2);
    expect(status()).toBe('Every pair is joined and every square is filled. Puzzles solved: 1.');
    expect($('.overlay h2').textContent).toBe('Solved!');
    expect($<HTMLButtonElement>('[data-hint]').disabled).toBe(true);
    expect(load('linkup:solved', 0)).toBe(1);
    taps(0); // finished: taps do nothing
    $<HTMLButtonElement>('.overlay .btn').click();
    expect(status()).toMatch(/^Join each pair/);
  });

  it('Hint draws a line, Undo takes it back, and Clear rubs out every line', () => {
    const { $, status, stored, taps } = setup(puzzle());
    expect($<HTMLButtonElement>('[data-undo]').disabled).toBe(true);
    expect($<HTMLButtonElement>('[data-clear]').disabled).toBe(true);
    $('[data-hint]').click();
    expect(status()).toBe('Hint: drew the line for 1.');
    expect(stored().paths[0]).toEqual([0, 5, 6, 1, 2]);
    $('[data-undo]').click();
    expect(stored().paths[0]).toEqual([]);
    taps(10, 11);
    $('[data-clear]').click();
    expect(stored().paths.every((p) => !p.length)).toBe(true);
    $('[data-undo]').click();
    expect(stored().paths[2]).toEqual([10, 11]);
  });

  it('keyboard: Enter on a square is a tap', () => {
    const { cell, stored } = setup(puzzle());
    cell(0).dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    cell(5).dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    cell(6).dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })); // a pointer's click: already handled
    expect(stored().paths[0]).toEqual([0, 5]);
  });

  it('ignores presses off the squares and moves without a drag', () => {
    const { $, cell, stored } = setup(puzzle());
    pointer($('[data-board]'), 'pointerdown');
    pointer(cell(5), 'pointermove');
    pointer(cell(5), 'pointerup');
    pointer(cell(5), 'pointercancel');
    expect(stored().paths.every((p) => !p.length)).toBe(true);
  });

  it('changes size from Settings, asks before New partway through, and ignores a broken save', () => {
    const { $, stored, taps } = setup(puzzle());
    expect($('[data-level="small"]').getAttribute('aria-pressed')).toBe('true');
    $('[data-level="small"]').click(); // already chosen
    expect(stored().paths).toEqual(puzzle().paths);
    $('[data-level="large"]').click(); // nothing drawn yet: no need to ask
    expect(stored().size).toBe(7);
    taps(stored().ends[0][0], stored().solution[0][1]);
    $('[data-new]').click();
    answerNewGame();
    expect(stored().size).toBe(7);
    expect(stored().paths.every((p) => !p.length)).toBe(true);
    document.body.replaceChildren();
    const broken = setup({ boardSize: 'small', size: 'x' });
    broken.unmount();
    expect(broken.stored().size).toBe(5);
  });
});

describe('Link Up colors', () => {
  const app = themes(appCss, ':root');
  const pairs = [...css.matchAll(/\.nl-(\d) {\s*background: (#[0-9a-f]{6});\s*color: (#[0-9a-f]{6});/g)].map(([, n, bg, ink]) => [n, bg, ink]);
  it('has a color for every pair in the largest puzzle', () => expect(pairs).toHaveLength(8));
  it.each(pairs)('pair %s’s number is readable on its disc (3:1, large bold)', (_n, bg, ink) => {
    expect(contrast(ink, bg)).toBeGreaterThanOrEqual(3);
  });
  it.each([
    ['light', app.light],
    ['dark', app.dark],
  ])('rims and the drawing marker show on the squares in the %s theme (3:1)', (_n, a) => {
    expect(contrast(a.text, a.surface)).toBeGreaterThanOrEqual(3);
    expect(contrast(a.highlight, a.surface)).toBeGreaterThanOrEqual(3);
  });
});
