import { describe, expect, it } from 'vitest';
import { seededRng } from '../../core/random';
import { LEVELS, begin, clearAll, extend, fillingLine, hint, isFilled, isJoined, isSolved, isValidState, joinedCount, lineAt, neighbors, newGame, pairAt, type Level } from './logic';
import { puzzle, solvedLines } from './test-fixtures';

describe('Link Up puzzles', () => {
  it('draws a line through every square, each square touching the next', () => {
    for (const size of [5, 6, 7]) {
      const line = fillingLine(size, seededRng(size));
      expect(new Set(line).size).toBe(size * size);
      for (let i = 1; i < line.length; i++) expect(neighbors(size, line[i - 1])).toContain(line[i]);
    }
  });

  it.each(Object.keys(LEVELS) as Level[])('makes %s puzzles that can be solved, numbered from the top', { timeout: 60_000 }, (level) => {
    const rng = seededRng(9);
    for (let i = 0; i < 50; i++) {
      const s = newGame(level, rng);
      expect(isValidState(s)).toBe(true);
      expect(s.ends).toHaveLength(LEVELS[level].pairs);
      for (const line of s.solution) expect(line.length).toBeGreaterThanOrEqual(3);
      const firsts = s.ends.map(([a, b]) => Math.min(a, b));
      expect(firsts).toEqual([...firsts].sort((a, b) => a - b));
      expect(isSolved({ ...s, paths: s.solution })).toBe(true);
    }
  });

  it('knows each square’s neighbors, across and up and down only', () => {
    expect(neighbors(5, 0).sort((a, b) => a - b)).toEqual([1, 5]);
    expect(neighbors(5, 12).sort((a, b) => a - b)).toEqual([7, 11, 13, 17]);
    expect(neighbors(5, 24).sort((a, b) => a - b)).toEqual([19, 23]);
  });
});

describe('Link Up drawing', () => {
  it('starts a line at a number, and carries it on square by square to its pair', () => {
    const started = begin(puzzle(), 0)!;
    expect(started.pair).toBe(0);
    let s = started.state;
    expect(s.paths[0]).toEqual([0]);
    expect(extend(s, 0, 6)).toBeNull(); // not next to the end
    s = extend(extend(extend(s, 0, 5)!, 0, 6)!, 0, 1)!;
    expect(isJoined(s, 0)).toBe(false);
    s = extend(s, 0, 2)!;
    expect(isJoined(s, 0)).toBe(true);
    expect(joinedCount(s)).toBe(1);
    expect(extend(s, 0, 3)).toBeNull(); // joined: it stops there
    expect(pairAt(s, 2)).toBe(0);
    expect(lineAt(s, 6)).toBe(0);
    expect(lineAt(s, 12)).toBeNull();
  });

  it('starts from either number, and starting again rubs the line out', () => {
    let s = begin(puzzle(), 2)!.state;
    s = extend(s, 0, 1)!;
    expect(s.paths[0]).toEqual([2, 1]);
    s = begin(s, 0)!.state;
    expect(s.paths[0]).toEqual([0]);
  });

  it('won’t go into another pair’s number, or start on an empty square', () => {
    const s = extend(begin(puzzle(), 0)!.state, 0, 1)!;
    expect(begin(s, 12)).toBeNull();
    expect(extend(s, 0, 2)!.paths[0]).toEqual([0, 1, 2]);
    const t = extend(begin(puzzle(), 3)!.state, 1, 8)!;
    expect(extend(t, 1, 7)!.paths[1]).toEqual([3, 8, 7]); // a square can only be its own pair's end
    expect(extend(extend(begin(puzzle(), 10)!.state, 2, 5)!, 2, 0)).toBeNull(); // pair 1's number
    expect(extend(puzzle(), 2, 11)).toBeNull(); // no line to carry on
  });

  it('going back over the line rubs it out, and a square on a line picks it up from there', () => {
    let s = begin(puzzle(), 10)!.state;
    s = extend(extend(extend(s, 2, 11)!, 2, 12)!, 2, 13)!;
    s = extend(s, 2, 12)!; // back
    expect(s.paths[2]).toEqual([10, 11, 12]);
    const picked = begin(s, 11)!;
    expect(picked.pair).toBe(2);
    expect(picked.state.paths[2]).toEqual([10, 11]);
  });

  it('drawing into another line cuts that line short', () => {
    let s = begin(puzzle(), 10)!.state;
    s = extend(extend(s, 2, 11)!, 2, 12)!;
    let t = begin(s, 15)!.state;
    t = extend(extend(t, 3, 16)!, 3, 11)!; // up into pair 3's line
    expect(t.paths[2]).toEqual([10]);
    expect(t.paths[3]).toEqual([15, 16, 11]);
  });

  it('is solved only when every pair is joined and every square is filled', () => {
    // Pair 1 straight across: everything joined, but 5 and 6 are empty.
    const lines = solvedLines();
    lines[0] = [0, 1, 2];
    const short = puzzle(lines);
    expect(joinedCount(short)).toBe(5);
    expect(isFilled(short)).toBe(false);
    expect(isSolved(short)).toBe(false);
    const done = puzzle(solvedLines());
    expect(isSolved(done)).toBe(true);
    expect(begin(done, 0)).toBeNull();
    expect(extend(done, 0, 3)).toBeNull();
    expect(clearAll(done).paths).toEqual([[], [], [], [], []]);
  });
});

describe('Link Up hints', () => {
  it('draws the first pair not yet joined, cutting lines in its way', () => {
    let s = begin(puzzle(), 10)!.state;
    s = extend(s, 2, 5)!; // pair 3 strays up into pair 1's way
    const h = hint(s)!;
    expect(h.pair).toBe(0);
    expect(h.state.paths[0]).toEqual([0, 5, 6, 1, 2]);
    expect(h.state.paths[2]).toEqual([10]);
  });

  it('once every pair is joined, redraws one joined another way', () => {
    const lines = solvedLines();
    lines[0] = [0, 1, 2];
    lines[1] = [7, 8, 9, 4, 3]; // the same line from the other end counts as the same
    const h = hint(puzzle(lines))!;
    expect(h.pair).toBe(0);
    expect(isSolved(h.state)).toBe(true);
    expect(hint(h.state)).toBeNull();
  });
});

describe('isValidState', () => {
  const good = puzzle([[0, 5], [], [], [], []]);
  it('accepts a puzzle part done', () => {
    expect(isValidState(good)).toBe(true);
    expect(isValidState(puzzle(solvedLines()))).toBe(true);
  });
  it.each([
    ['null', null],
    ['bad size name', { ...good, boardSize: 'huge' }],
    ['wrong size', { ...good, size: 6 }],
    ['missing pair', { ...good, ends: good.ends.slice(1) }],
    ['a number used twice', { ...good, ends: [[0, 2], [0, 7], ...good.ends.slice(2)] }],
    ['a solution that skips a square', { ...good, solution: [[0, 1, 2], ...good.solution.slice(1)] }],
    ['a solution that jumps', { ...good, solution: [[0, 6, 1, 2], ...good.solution.slice(1)] }],
    ['a line not from its number', { ...good, paths: [[5, 6], [], [], [], []] }],
    ['a line through another number', { ...good, paths: [[], [], [10, 5, 0], [], []] }],
    ['a line past its own pair', { ...good, paths: [[0, 1, 2, 3], [], [], [], []] }],
    ['lines that overlap', { ...good, paths: [[0, 5, 6], [], [10, 11, 6], [], []] }],
    ['a line that jumps', { ...good, paths: [[0, 6], [], [], [], []] }],
  ])('rejects %s', (_name, s) => {
    expect(isValidState(s)).toBe(false);
  });
});
