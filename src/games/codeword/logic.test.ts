import { describe, expect, it } from 'vitest';
import { isWord } from '../../core/dictionary';
import { seededRng } from '../../core/random';
import { EVERYDAY } from '../everyday';
import { SIZE, assign, clear, hint, isSolved, isValidState, letterAt, newGame, runs, usedNumbers } from './logic';
import { tiny } from './test-fixtures';

describe('Codeword puzzles', () => {
  it('finds every run of two or more squares across and down', () => {
    const s = tiny();
    expect(runs(s.numbers)).toEqual([
      [0, 1, 2],
      [0, SIZE, 2 * SIZE],
    ]);
  });

  it('builds grids of everyday words, every run a word, with two letters given', { timeout: 60_000 }, () => {
    const rng = seededRng(2);
    for (let i = 0; i < 15; i++) {
      const s = newGame(rng);
      expect(isValidState(s)).toBe(true);
      const words = runs(s.numbers).map((run) => run.map((c) => s.key[s.numbers[c]]).join(''));
      expect(words.length).toBeGreaterThanOrEqual(5);
      for (const w of words) expect(EVERYDAY.has(w) || isWord(w), w).toBe(true);
      expect(new Set(usedNumbers(s)).size).toBeGreaterThanOrEqual(16);
      expect(s.numbers.filter(Boolean).length).toBeGreaterThanOrEqual(SIZE * SIZE * 0.5);
      expect(s.given).toHaveLength(2);
      for (const n of s.given) expect(s.guesses[n]).toBe(s.key[n]);
    }
  });
});

describe('Codeword play', () => {
  it('puts a letter on a number, everywhere it appears', () => {
    const s = assign(tiny(), 3, 'C')!;
    expect(letterAt(s, 0)).toBe('c');
    expect(letterAt(s, 1)).toBe('a'); // given
    expect(letterAt(s, SIZE)).toBe('a');
  });

  it('moves a letter that’s already on another number, but never a given one', () => {
    let s = assign(tiny(), 3, 'c')!;
    s = assign(s, 20, 'c')!;
    expect(s.guesses[3]).toBe('');
    expect(s.guesses[20]).toBe('c');
    expect(assign(s, 3, 'a')).toBeNull(); // A is given to 1
    expect(assign(s, 1, 'z')).toBeNull(); // 1 is given
    expect(assign(s, 5, 'z')).toBeNull(); // 5 isn't in the grid
    expect(assign(s, 3, '!')).toBeNull();
  });

  it('takes a letter off, but not a given one', () => {
    const s = assign(tiny(), 3, 'c')!;
    expect(clear(s, 3)!.guesses[3]).toBe('');
    expect(clear(s, 1)).toBeNull();
    expect(clear(s, 18)).toBeNull(); // nothing on it
  });

  it('is solved when every number has a letter and every run is a word', () => {
    let s = assign(assign(tiny(), 3, 'c')!, 20, 't')!;
    expect(isSolved(s)).toBe(false);
    s = assign(s, 18, 'x')!; // CAX isn't a word
    expect(isSolved(s)).toBe(false);
    s = assign(s, 18, 'r')!;
    expect(isSolved(s)).toBe(true);
    expect(assign(s, 3, 'b')).toBeNull();
    expect(clear(s, 3)).toBeNull();
    // Another answer that also spells real words counts too: BAT and BAR.
    const other = assign(assign(assign(tiny(), 3, 'b')!, 20, 't')!, 18, 'r')!;
    expect(isSolved(other)).toBe(true);
  });
});

describe('Codeword hints', () => {
  it('gives the picked number’s letter, or else the most used one still to find', () => {
    const picked = hint(tiny(), 18)!;
    expect(picked.number).toBe(18);
    expect(picked.state.guesses[18]).toBe('r');
    expect(picked.state.given).toContain(18);
    const most = hint(tiny())!;
    expect([3, 18, 20]).toContain(most.number);
    expect(hint(tiny(), 1)!.number).not.toBe(1); // 1 is already right
  });

  it('takes the hinted letter off any other number, and stops once solved', () => {
    const s = assign(tiny(), 20, 'r')!;
    const h = hint(s, 18)!;
    expect(h.state.guesses[18]).toBe('r');
    expect(h.state.guesses[20]).toBe('');
    let t = tiny();
    while (!isSolved(t)) t = hint(t)!.state;
    expect(hint(t)).toBeNull();
  });
});

describe('isValidState', () => {
  const good = tiny();
  it('accepts a puzzle', () => expect(isValidState(good)).toBe(true));
  it.each([
    ['null', null],
    ['a short grid', { ...good, numbers: good.numbers.slice(1) }],
    ['a number past 26', { ...good, numbers: [27, ...good.numbers.slice(1)] }],
    ['a key that isn’t the alphabet', { ...good, key: ['', ...'abcdefghijklmnopqrstuvwxyy'] }],
    ['a letter on two numbers', { ...good, guesses: good.guesses.map((g, n) => (n === 3 ? 'a' : g)) }],
    ['a bad guess', { ...good, guesses: good.guesses.map((g, n) => (n === 3 ? 'AB' : g)) }],
    ['a given letter that’s wrong', { ...good, given: [3] }],
    ['a run that isn’t a word', { ...good, key: ['', ...'bacdefghijklmnopqrstuvwxyz'] }],
  ])('rejects %s', (_name, s) => {
    expect(isValidState(s)).toBe(false);
  });
});
