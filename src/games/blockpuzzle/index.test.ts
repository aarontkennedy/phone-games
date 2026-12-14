import { describe, expect, it, vi } from 'vitest';
import css from './style.css?raw';
import appCss from '../../style.css?raw';
import { load, save } from '../../core/storage';
import { contrast, themes } from '../../test/contrast';
import { answerNewGame, makeContainer, pointer, track } from '../../test/helpers';
import { mount } from './index';
import { SIZE, type State } from './logic';

function setup(saved: State | null = null) {
  if (saved) save('blockpuzzle:state', saved);
  const container = makeContainer();
  const unmount = track(mount(container));
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => container.querySelector<T>(sel)!;
  const stored = () => load<State>('blockpuzzle:state', null as unknown as State);
  const status = () => $('[data-status]').textContent;
  const cell = (r: number, c: number) => $(`[data-cell="${r * SIZE + c}"]`);
  const piece = (slot: number) => $(`[data-piece="${slot}"]`);
  const ghosts = () => [...container.querySelectorAll<HTMLElement>('.bp-cell.ghost')].map((e) => Number(e.dataset.cell));
  return { container, unmount, $, stored, status, cell, piece, ghosts };
}

const empty = () => Array<number>(SIZE * SIZE).fill(0);
const game = (board = empty(), tray: (string | null)[] = ['square2', 'dot', 'across3'], score = 0): State => ({ board, tray, score, over: false });

describe('Block Puzzle screen', () => {
  it('shows the board and three pieces, and places one in two taps', () => {
    const { container, cell, piece, ghosts, stored, status, $ } = setup(game());
    expect(container.querySelectorAll('.bp-cell')).toHaveLength(64);
    expect(container.querySelectorAll('[data-piece]')).toHaveLength(3);
    expect(piece(0).getAttribute('aria-label')).toBe('Piece of 4 squares');
    expect(status()).toMatch(/^Drag a piece onto the board/);
    cell(0, 0).click(); // no piece picked yet
    expect(status()).toBe('Pick a piece first: tap one below the board.');
    piece(0).click();
    expect(piece(0).getAttribute('aria-pressed')).toBe('true');
    expect(status()).toMatch(/^Tap a square for the middle of the piece/);
    cell(4, 4).click();
    expect(ghosts()).toEqual([4 * 8 + 4, 4 * 8 + 5, 5 * 8 + 4, 5 * 8 + 5]);
    expect(cell(4, 4).getAttribute('aria-label')).toBe('Row 5, column 5, empty, piece goes here');
    expect(stored().score).toBe(0);
    cell(2, 2).click(); // moves it
    expect(ghosts()).toEqual([18, 19, 26, 27]);
    cell(3, 3).click(); // an outlined square: put it down
    expect(stored().board[18]).toBeGreaterThan(0);
    expect(stored().tray).toEqual([null, 'dot', 'across3']);
    expect(stored().score).toBe(4);
    expect($('[data-score]').textContent).toBe('4');
    expect(ghosts()).toEqual([]);
    expect(container.querySelector('[data-piece="0"]')).toBeNull(); // its slot is empty now
  });

  it('tapping the picked piece again puts it back', () => {
    const { piece } = setup(game());
    piece(1).click();
    piece(1).click();
    expect(piece(1).getAttribute('aria-pressed')).toBe('false');
    piece(1).click();
    piece(2).click();
    expect(piece(1).getAttribute('aria-pressed')).toBe('false');
    expect(piece(2).getAttribute('aria-pressed')).toBe('true');
  });

  it('says when a piece doesn’t fit, and won’t place it', () => {
    const board = empty();
    board[3 * 8 + 3] = 1;
    const { piece, cell, status, stored, container } = setup(game(board));
    piece(0).click();
    cell(3, 3).click();
    expect(container.querySelectorAll('.bp-cell.ghost.bad')).toHaveLength(4);
    expect(status()).toBe('It doesn’t fit there. Tap another square.');
    cell(3, 3).click();
    expect(stored().score).toBe(0);
  });

  it('clears a full line and says what it scored', () => {
    const board = empty();
    for (let c = 0; c < 7; c++) board[c] = 2;
    const { piece, cell, status, stored, container } = setup(game(board));
    piece(1).click();
    cell(0, 7).click();
    cell(0, 7).click();
    expect(stored().board.slice(0, 8)).toEqual(Array(8).fill(0));
    expect(status()).toBe('A line cleared: 11 points.');
    expect(container.querySelectorAll('.bp-cell.clear')).toHaveLength(8);
  });

  it('drags a piece onto the board, aimed above the finger', () => {
    const { piece, $, stored, ghosts } = setup(game());
    const grid = $('.bp-grid');
    // An 8 by 8 grid of 40px squares at the top left of the page.
    grid.getBoundingClientRect = () => ({ left: 0, top: 0, width: 320, height: 320, right: 320, bottom: 320, x: 0, y: 0, toJSON: () => ({}) });
    pointer(piece(2), 'pointerdown', { x: 300, y: 500 });
    pointer(window as unknown as Element, 'pointermove', { x: 302, y: 502 }); // a wobble, not a drag
    expect(ghosts()).toEqual([]);
    pointer(window as unknown as Element, 'pointermove', { x: 100, y: 200 }); // over row 3, column 2
    expect(ghosts()).toEqual([3 * 8 + 1, 3 * 8 + 2, 3 * 8 + 3]);
    pointer(window as unknown as Element, 'pointermove', { x: 100, y: 205 }); // the same square: nothing to redraw
    pointer(window as unknown as Element, 'pointermove', { x: 100, y: 900 }); // off the board
    expect(ghosts()).toEqual([]);
    pointer(window as unknown as Element, 'pointermove', { x: 100, y: 200 });
    pointer(window as unknown as Element, 'pointerup', { x: 100, y: 200 });
    expect(stored().tray).toEqual(['square2', 'dot', null]);
    expect(stored().board[25]).toBeGreaterThan(0);
  });

  it('a drag let go off the board, or a stray pointer, places nothing', () => {
    const { piece, $, stored, ghosts } = setup(game());
    $('.bp-grid').getBoundingClientRect = () => ({ left: 0, top: 0, width: 320, height: 320, right: 320, bottom: 320, x: 0, y: 0, toJSON: () => ({}) });
    pointer(piece(0), 'pointerdown', { x: 300, y: 500, id: 1 });
    pointer(window as unknown as Element, 'pointermove', { x: 100, y: 200, id: 2 }); // another finger
    expect(ghosts()).toEqual([]);
    pointer(window as unknown as Element, 'pointermove', { x: 100, y: 900, id: 1 });
    pointer(window as unknown as Element, 'pointerup', { x: 100, y: 900, id: 2 });
    pointer(window as unknown as Element, 'pointerup', { x: 100, y: 900, id: 1 });
    expect(stored().score).toBe(0);
    pointer(piece(0), 'pointerdown', { x: 300, y: 500 });
    pointer(window as unknown as Element, 'pointercancel');
    pointer(window as unknown as Element, 'pointerup', { x: 100, y: 200 });
    expect(stored().score).toBe(0);
    // A tap with no layout (jsdom's zero-size grid) still picks the piece.
    $('.bp-grid').getBoundingClientRect = () => ({ left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON: () => ({}) });
    pointer(piece(1), 'pointerdown', { x: 10, y: 10 });
    pointer(window as unknown as Element, 'pointermove', { x: 50, y: 50 });
    expect(ghosts()).toEqual([]);
    pointer(window as unknown as Element, 'pointerup', { x: 50, y: 50 });
    pointer(piece(1), 'pointerdown', { x: 10, y: 10 });
    pointer(window as unknown as Element, 'pointerup', { x: 10, y: 10 });
    expect(piece(1).getAttribute('aria-pressed')).toBe('true');
  });

  it('Hint outlines a piece and where it goes', () => {
    const board = empty();
    for (let c = 1; c < 8; c++) board[c] = 3;
    const { $, piece, cell, status, stored, ghosts } = setup(game(board));
    $('[data-hint]').click();
    expect(piece(1).classList.contains('hint')).toBe(true);
    expect(ghosts()).toEqual([0]);
    expect(status()).toBe('Hint: tap the outlined squares to place the piece there.');
    cell(0, 0).click();
    expect(stored().score).toBe(11);
  });

  it('fades a piece with no room, and ends the game when nothing fits', () => {
    const board = Array.from({ length: 64 }, (_, i) => (((i % 8) + Math.floor(i / 8)) % 3 === 0 ? 0 : 1));
    const { piece, cell, container, status, $, stored } = setup(game(board, ['dot', 'square3', null], 50));
    expect(piece(1).classList.contains('stuck')).toBe(true);
    expect(piece(1).getAttribute('aria-label')).toBe('Piece of 9 squares, no room for it');
    piece(0).click();
    cell(0, 0).click();
    cell(0, 0).click();
    expect(stored().over).toBe(true);
    expect(container.querySelector('.overlay')!.textContent).toContain('No room left');
    expect(status()).toBe('No piece fits anywhere. Final score 51.');
    expect($<HTMLButtonElement>('[data-hint]').disabled).toBe(true);
    $('[data-hint]').click();
    cell(3, 3).click();
    expect(stored().score).toBe(51);
    expect($('[data-best]').textContent).toBe('51');
    container.querySelector<HTMLButtonElement>('.overlay button')!.click();
    expect(stored().score).toBe(0);
    expect(load('blockpuzzle:best', 0)).toBe(51);
  });

  it('asks before throwing away a game in progress, and picks up where you left off', () => {
    const first = setup(game(empty(), ['dot', 'dot', 'dot'], 7));
    first.$('[data-new]').click();
    answerNewGame('keep');
    expect(first.stored().score).toBe(7);
    first.unmount();
    const again = setup();
    expect(again.$('[data-score]').textContent).toBe('7');
    again.$('[data-new]').click();
    answerNewGame('new');
    expect(again.stored().score).toBe(0);
  });

  it('starts over when the saved game is broken', () => {
    save('blockpuzzle:state', { board: [1, 2, 3] });
    const { $, container } = setup();
    expect($('[data-score]').textContent).toBe('0');
    expect([...container.querySelectorAll('.bp-cell')].filter((c) => /bp-c\d/.test(c.className))).toHaveLength(0);
    expect(container.querySelectorAll('[data-piece]')).toHaveLength(3);
  });

  it('a piece can be picked from the keyboard', () => {
    const { piece } = setup(game());
    piece(2).dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    expect(piece(2).getAttribute('aria-pressed')).toBe('true');
    piece(2).dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })); // a finger's click: already handled
    expect(piece(2).getAttribute('aria-pressed')).toBe('true');
  });

  it('vibrates on placing, where phones can', () => {
    const vibrate = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrate });
    const { piece, cell } = setup(game());
    piece(1).click();
    cell(0, 0).click();
    cell(0, 0).click();
    expect(vibrate).toHaveBeenCalledWith(15);
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: undefined });
  });
});

describe('Block Puzzle colors', () => {
  const t = themes(css, '.bp');
  const app = themes(appCss, ':root');
  it.each(['light', 'dark'] as const)('pieces and outlines stand out from the board in %s mode', (mode) => {
    const c = t[mode];
    const a = app[mode];
    for (let i = 1; i <= 7; i++) expect(contrast(c[`bp-${i}`], a.board), `bp-${i}`).toBeGreaterThanOrEqual(3);
    expect(contrast(a.highlight, a.board)).toBeGreaterThanOrEqual(3);
    expect(contrast(a.danger, a.board)).toBeGreaterThanOrEqual(3);
  });
});
