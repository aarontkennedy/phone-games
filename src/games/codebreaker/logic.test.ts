import { describe, expect, it } from 'vitest';
import { seededRng } from '../../core/random';
import { GUESSES, clear, clueFor, erase, hint, isOver, isValidState, isWon, newGame, possible, put, submit, useHint, type State } from './logic';

const at = (secret: number[], o: Partial<State> = {}): State => ({ secret, guesses: [], current: [null, null, null, null], ...o });
/** Fills the slots and makes the guess. */
function guess(s: State, code: number[]): State {
  for (const c of code) s = put(s, c)!;
  return submit(s)!;
}

describe('Code Breaker clues', () => {
  it('counts right places, then right colors in the wrong place', () => {
    expect(clueFor([0, 1, 2, 3], [0, 1, 2, 3])).toEqual({ exact: 4, near: 0 });
    expect(clueFor([0, 1, 2, 3], [3, 2, 1, 0])).toEqual({ exact: 0, near: 4 });
    expect(clueFor([0, 1, 2, 3], [4, 4, 5, 5])).toEqual({ exact: 0, near: 0 });
    expect(clueFor([0, 1, 2, 3], [0, 2, 4, 4])).toEqual({ exact: 1, near: 1 });
  });

  it('counts a repeated color only as often as it’s in the code', () => {
    expect(clueFor([0, 0, 1, 1], [0, 1, 0, 1])).toEqual({ exact: 2, near: 2 });
    expect(clueFor([0, 1, 2, 3], [0, 0, 0, 0])).toEqual({ exact: 1, near: 0 });
    expect(clueFor([1, 0, 0, 2], [0, 3, 3, 0])).toEqual({ exact: 0, near: 2 });
    expect(clueFor([1, 0, 2, 2], [0, 0, 0, 3])).toEqual({ exact: 1, near: 0 });
  });
});

describe('Code Breaker play', () => {
  it('fills slots in order, clears them, and guesses once all four are filled', () => {
    let s = at([0, 1, 2, 3]);
    s = put(put(s, 5)!, 4)!;
    expect(s.current).toEqual([5, 4, null, null]);
    expect(submit(s)).toBeNull();
    s = clear(s, 0)!;
    expect(s.current).toEqual([null, 4, null, null]);
    expect(clear(s, 0)).toBeNull(); // already empty
    expect(clear(s, 9)).toBeNull();
    s = put(s, 3)!; // the first empty slot
    expect(s.current).toEqual([3, 4, null, null]);
    s = erase(s)!; // the last filled one
    expect(s.current).toEqual([3, null, null, null]);
    expect(erase(at([0, 1, 2, 3]))).toBeNull();
    expect(put(s, 6)).toBeNull();
    expect(put(s, -1)).toBeNull();
    s = put(put(put(s, 3)!, 2)!, 1)!;
    expect(put(s, 0)).toBeNull(); // full
    s = submit(s)!;
    expect(s.guesses).toEqual([{ code: [3, 3, 2, 1], clue: { exact: 1, near: 2 } }]);
    expect(s.current).toEqual([null, null, null, null]);
  });

  it('is won on the right code, and lost after the last guess', () => {
    const won = guess(at([2, 2, 4, 0]), [2, 2, 4, 0]);
    expect(isWon(won)).toBe(true);
    expect(isOver(won)).toBe(true);
    expect(put(won, 1)).toBeNull();
    let s = at([2, 2, 4, 0]);
    for (let i = 0; i < GUESSES; i++) s = guess(s, [1, 1, 1, 1]);
    expect(isWon(s)).toBe(false);
    expect(isOver(s)).toBe(true);
    expect(submit({ ...s, current: [1, 1, 1, 1] })).toBeNull();
    expect(clear({ ...s, current: [1, null, null, null] }, 0)).toBeNull();
  });

  it('makes random codes of four colors', () => {
    const s = newGame(seededRng(5));
    expect(s.secret).toHaveLength(4);
    expect(isValidState(s)).toBe(true);
  });
});

describe('Code Breaker hints', () => {
  it('opens with two of one color and two of another', () => {
    expect(hint(at([3, 4, 5, 0]))).toEqual({ code: [0, 0, 1, 1], left: 1296 });
  });

  it('keeps only the codes that fit every clue, and suggests one of them', () => {
    const s = guess(at([3, 4, 5, 0]), [0, 0, 1, 1]);
    const codes = possible(s);
    expect(codes.length).toBeLessThan(1296);
    expect(codes).toContainEqual([3, 4, 5, 0]);
    for (const c of codes) expect(clueFor(c, [0, 0, 1, 1])).toEqual(s.guesses[0].clue);
    const h = hint(s)!;
    expect(h.left).toBe(codes.length);
    expect(codes).toContainEqual(h.code);
    expect(useHint(s)!.current).toEqual(h.code);
  });

  it('always cracks the code within the guesses allowed', { timeout: 60_000 }, () => {
    const rng = seededRng(2);
    for (let i = 0; i < 40; i++) {
      let s = newGame(rng);
      while (!isOver(s)) s = submit(useHint(s)!)!;
      expect(isWon(s)).toBe(true);
      expect(s.guesses.length).toBeLessThanOrEqual(6);
    }
    expect(hint(guess(at([1, 1, 1, 1]), [1, 1, 1, 1]))).toBeNull();
    expect(useHint(guess(at([1, 1, 1, 1]), [1, 1, 1, 1]))).toBeNull();
  });
});

describe('isValidState', () => {
  const good = guess(at([0, 1, 2, 3]), [3, 3, 2, 1]);
  const won = guess(at([0, 1, 2, 3]), [0, 1, 2, 3]);
  it.each([
    ['null', null],
    ['short code', { ...good, secret: [0, 1, 2] }],
    ['bad color', { ...good, secret: [0, 1, 2, 6] }],
    ['wrong clue', { ...good, guesses: [{ code: [3, 3, 2, 1], clue: { exact: 4, near: 0 } }] }],
    ['a guess after the win', { ...won, guesses: [...won.guesses, ...good.guesses] }],
    ['too many guesses', { ...good, guesses: Array(GUESSES + 1).fill(good.guesses[0]) }],
    ['bad slot', { ...good, current: [7, null, null, null] }],
    ['missing guess', { ...good, guesses: [null] }],
  ])('rejects %s', (_name, s) => {
    expect(isValidState(s)).toBe(false);
  });
});
