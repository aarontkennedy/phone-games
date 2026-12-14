import { describe, expect, it } from 'vitest';
import { seededRng } from '../../core/random';
import { SHAPES, SHAPE_NAMES, SIZE, aim, deal, extent, fits, fitsAnywhere, fullLines, hint, isValidState, linePoints, newGame, place, spots, type State } from './logic';

/** A board from rows of '#' (filled) and '.' (empty). */
const boardOf = (...rows: string[]) => rows.join('').split('').map((ch) => (ch === '#' ? 1 : 0));
const empty = () => Array<number>(SIZE * SIZE).fill(0);
const state = (board: number[], tray: (string | null)[], score = 0): State => ({ board, tray, score, over: false });

describe('Block Puzzle pieces', () => {
  it('are made of joined squares from the top-left corner, each family in one of 7 colors', () => {
    for (const name of SHAPE_NAMES) {
      const { cells, color } = SHAPES[name];
      expect(Math.min(...cells.map(([r]) => r))).toBe(0);
      expect(Math.min(...cells.map(([, c]) => c))).toBe(0);
      expect(new Set(cells.map(([r, c]) => `${r},${c}`)).size).toBe(cells.length);
      expect(color).toBeGreaterThanOrEqual(1);
      expect(color).toBeLessThanOrEqual(7);
    }
    expect(extent('across5')).toEqual([1, 5]);
    expect(extent('bigA')).toEqual([3, 3]);
    expect(extent('tall')).toEqual([3, 2]);
  });

  it('fit only on empty squares inside the board', () => {
    const board = empty();
    board[0] = 1;
    expect(fits(board, 'dot', 0, 0)).toBe(false);
    expect(fits(board, 'dot', 0, 1)).toBe(true);
    expect(fits(board, 'across5', 0, 3)).toBe(true);
    expect(fits(board, 'across5', 0, 4)).toBe(false); // hangs off the right
    expect(fits(board, 'down2', 7, 0)).toBe(false); // hangs off the bottom
    expect(fits(board, 'dot', -1, 0)).toBe(false);
    expect(spots(empty(), 'square3')).toHaveLength(36);
    expect(fitsAnywhere(Array<number>(SIZE * SIZE).fill(1), 'dot')).toBe(false);
  });

  it('aims a piece by its middle, kept on the board', () => {
    expect(aim('square3', 4, 4)).toEqual([3, 3]);
    expect(aim('square3', 0, 0)).toEqual([0, 0]); // would hang off the top left
    expect(aim('across5', 7, 7)).toEqual([7, 3]);
    expect(aim('dot', 2, 5)).toEqual([2, 5]);
  });
});

describe('Block Puzzle play', () => {
  it('starts on an empty board with three pieces', () => {
    const s = newGame(seededRng(1));
    expect(s.board.every((v) => v === 0)).toBe(true);
    expect(s.tray).toHaveLength(3);
    expect(s.score).toBe(0);
    expect(isValidState(s)).toBe(true);
  });

  it('scores a point a square, and more for lines cleared together', () => {
    expect([1, 2, 3, 4].map(linePoints)).toEqual([10, 30, 60, 100]);
    const s = state(empty(), ['square2', 'dot', 'dot']);
    const done = place(s, 0, 3, 3)!;
    expect(done.filled).toEqual([27, 28, 35, 36]);
    expect(done.lines).toBe(0);
    expect(done.state.score).toBe(4);
    expect(done.state.tray).toEqual([null, 'dot', 'dot']);
    expect(done.state.board[27]).toBe(SHAPES.square2.color);
  });

  it('clears full rows and columns, both at once', () => {
    const board = boardOf(
      '#######.',
      '.......#',
      '.......#',
      '.......#',
      '.......#',
      '.......#',
      '.......#',
      '.......#',
    );
    const done = place(state(board, ['dot', 'dot', 'dot']), 1, 0, 7)!;
    expect(done.lines).toBe(2);
    expect(done.cleared).toHaveLength(15); // the corner counts once
    expect(done.state.board.every((v) => v === 0)).toBe(true);
    expect(done.state.score).toBe(1 + 30);
    expect(fullLines(done.state.board)).toEqual({ rows: [], cols: [] });
  });

  it('refills the tray once all three are down', () => {
    let s = state(empty(), ['dot', 'dot', 'dot']);
    s = place(s, 0, 0, 0)!.state;
    s = place(s, 2, 5, 5)!.state;
    expect(s.tray).toEqual([null, 'dot', null]);
    s = place(s, 1, 7, 7, seededRng(3))!.state;
    expect(s.tray.every((t) => t !== null)).toBe(true);
  });

  it('turns away a piece that doesn’t fit, a used slot, and a finished game', () => {
    const board = empty();
    board[0] = 1;
    const s = state(board, ['dot', null, 'across5']);
    expect(place(s, 0, 0, 0)).toBeNull();
    expect(place(s, 1, 3, 3)).toBeNull();
    expect(place(s, 2, 0, 4)).toBeNull();
    expect(place({ ...s, over: true }, 0, 5, 5)).toBeNull();
  });

  it('ends when no piece left fits anywhere', () => {
    // Filled but for diagonal gaps, so no line is full and no 3 by 3 square is free.
    const board = Array.from({ length: SIZE * SIZE }, (_, i) => (((i % SIZE) + Math.floor(i / SIZE)) % 3 === 0 ? 0 : 1));
    const done = place(state(board, ['dot', 'square3', null]), 0, 0, 0)!;
    expect(done.lines).toBe(0);
    expect(done.state.over).toBe(true);
    expect(isValidState(done.state)).toBe(true);
  });

  it('deals pieces at least one of which fits, when one can', () => {
    const rng = seededRng(5);
    const nearlyFull = boardOf('........', ...Array<string>(7).fill('.#######'));
    for (let i = 0; i < 20; i++) expect(deal(nearlyFull, rng).some((n) => fitsAnywhere(nearlyFull, n))).toBe(true);
    // A full board: nothing can fit, so it gives up and deals anyway.
    expect(deal(Array<number>(SIZE * SIZE).fill(1), rng)).toHaveLength(3);
  });
});

describe('Block Puzzle Hint', () => {
  it('clears a line when it can', () => {
    const board = boardOf('####.###', ...Array<string>(7).fill('........'));
    const h = hint(state(board, ['square2', 'dot', 'across2']))!;
    expect(h).toEqual({ slot: 1, r: 0, c: 4 });
  });

  it('leaves room for the other pieces', () => {
    // A 3 by 3 hole at the top left and scattered single squares elsewhere: the big
    // square must go in the hole, so the dot shouldn't.
    const board = boardOf(
      '...#.#.#',
      '...#.#.#',
      '...#####',
      '#.#.#.#.',
      '.#.#.#.#',
      '#.#.#.#.',
      '.#.#.#.#',
      '#.#.#.#.',
    );
    const s = state(board, ['dot', 'square3', null]);
    const h = hint(s)!;
    const after = place(s, h.slot, h.r, h.c)!.state;
    expect(after.tray.filter((t) => t !== null).every((t) => fitsAnywhere(after.board, t!))).toBe(true);
  });

  it('has nothing to say when nothing fits or the game is over', () => {
    const full = Array<number>(SIZE * SIZE).fill(1);
    full[1] = 0;
    full[8] = 0;
    expect(hint(state(full, ['square2', null, null]))).toBeNull();
    expect(hint({ ...state(empty(), ['dot', 'dot', 'dot']), over: true })).toBeNull();
  });
});

describe('isValidState', () => {
  it('accepts games in play and over', () => {
    expect(isValidState(newGame(seededRng(2)))).toBe(true);
  });

  it('turns away broken saves', () => {
    const s = newGame(seededRng(2));
    expect(isValidState(null)).toBe(false);
    expect(isValidState({ ...s, board: s.board.slice(1) })).toBe(false);
    expect(isValidState({ ...s, board: s.board.map((_, i) => (i === 0 ? 9 : 0)) })).toBe(false);
    expect(isValidState({ ...s, tray: ['toString', 'dot', 'dot'] })).toBe(false);
    expect(isValidState({ ...s, tray: [null, null, null] })).toBe(false);
    expect(isValidState({ ...s, tray: ['dot', 'dot'] })).toBe(false);
    expect(isValidState({ ...s, score: -1 })).toBe(false);
    expect(isValidState({ ...s, over: true })).toBe(false); // pieces still fit
    expect(isValidState({ ...s, board: boardOf('########', ...Array<string>(7).fill('........')) })).toBe(false); // a full row left standing
  });
});
