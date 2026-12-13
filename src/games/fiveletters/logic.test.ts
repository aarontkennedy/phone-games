import { describe, expect, it } from 'vitest';
import { isWord } from '../../core/dictionary';
import { seededRng } from '../../core/random';
import { GUESSES, erase, hint, isOver, isValidState, isWon, letterMarks, marks, newRound, possible, submit, type, useHint, whyNot, type State } from './logic';
import { ANSWERS } from './words';

const at = (answer: string, o: Partial<State> = {}): State => ({ answer, guesses: [], current: '', stats: { won: 0, played: 0, streak: 0 }, ...o });
/** Types a word and makes the guess. */
function guess(s: State, word: string): State {
  for (const l of word) s = type(s, l)!;
  return submit(s)!;
}

describe('Five Letters words', () => {
  it('are everyday 5-letter words, each once, all in the word list', () => {
    expect(ANSWERS.length).toBeGreaterThan(500);
    expect(new Set(ANSWERS).size).toBe(ANSWERS.length);
    for (const w of ANSWERS) {
      expect(w, w).toMatch(/^[a-z]{5}$/);
      expect(isWord(w), w).toBe(true);
    }
  });
});

describe('Five Letters marks', () => {
  it('marks right places, letters somewhere else, and letters not in the word', () => {
    expect(marks('crane', 'crane')).toEqual(['right', 'right', 'right', 'right', 'right']);
    expect(marks('crane', 'nacre')).toEqual(['near', 'near', 'near', 'near', 'right']);
    expect(marks('crane', 'fluid')).toEqual(['out', 'out', 'out', 'out', 'out']);
  });

  it('marks a repeated letter only as often as the word has it, right places first', () => {
    // One E in the word: the E in the right place gets it, the others are out.
    expect(marks('beach', 'eerie')).toEqual(['out', 'right', 'out', 'out', 'out']);
    expect(marks('beach', 'eagle')).toEqual(['near', 'near', 'out', 'out', 'out']);
    expect(marks('crane', 'geese')).toEqual(['out', 'out', 'out', 'out', 'right']);
    // Two Ls in the word, three guessed: the two in the right places use them both up.
    expect(marks('hello', 'lulls')).toEqual(['out', 'out', 'right', 'right', 'out']);
  });

  it('keeps the best mark each letter has had, for the keys', () => {
    const s = guess(guess(at('crane'), 'nacre'), 'crane');
    const m = letterMarks(s);
    expect(m.get('c')).toBe('right');
    expect(m.get('n')).toBe('right');
    expect(letterMarks(guess(at('crane'), 'fluid')).get('f')).toBe('out');
  });
});

describe('Five Letters play', () => {
  it('types, rubs out, and only takes real 5-letter words', () => {
    let s = type(type(at('crane'), 'C')!, 'r')!;
    expect(s.current).toBe('cr');
    expect(whyNot(s)).toBe('Type 5 letters.');
    expect(submit(s)).toBeNull();
    s = erase(s)!;
    expect(s.current).toBe('c');
    expect(erase(at('crane'))).toBeNull();
    expect(type(s, '1')).toBeNull();
    for (const l of 'xxxx') s = type(s, l)!;
    expect(type(s, 'a')).toBeNull(); // full
    expect(whyNot(s)).toBe('CXXXX isn’t in the word list.');
    const g = guess(at('crane'), 'slate');
    expect(g.guesses).toEqual(['slate']);
    expect(g.current).toBe('');
  });

  it('is won on the word, and lost after six guesses, counting wins and the streak', () => {
    const won = guess(guess(at('crane', { stats: { won: 2, played: 3, streak: 2 } }), 'slate'), 'crane');
    expect(isWon(won)).toBe(true);
    expect(won.stats).toEqual({ won: 3, played: 4, streak: 3 });
    expect(type(won, 'a')).toBeNull();
    expect(erase({ ...won, current: 'a' })).toBeNull();
    expect(whyNot(won)).toBe('The round is over.');
    let lost = at('crane', { stats: { won: 3, played: 4, streak: 3 } });
    for (let i = 0; i < GUESSES; i++) lost = guess(lost, 'slate');
    expect(isOver(lost)).toBe(true);
    expect(isWon(lost)).toBe(false);
    expect(lost.stats).toEqual({ won: 3, played: 5, streak: 0 });
  });

  it('picks a hidden word from the everyday list, keeping the stats', () => {
    const s = newRound({ won: 1, played: 1, streak: 1 }, seededRng(4));
    expect(ANSWERS).toContain(s.answer);
    expect(s.stats.won).toBe(1);
    expect(isValidState(s)).toBe(true);
  });
});

describe('Five Letters hints', () => {
  it('keeps only the everyday words that fit every mark, and suggests one of them', () => {
    const s = guess(at('crane'), 'slate');
    const words = possible(s);
    expect(words).toContain('crane');
    for (const w of words) expect(marks(w, 'slate')).toEqual(marks('crane', 'slate'));
    const h = hint(s)!;
    expect(h.left).toBe(words.length);
    expect(words).toContain(h.word);
    expect(useHint(s)!.current).toBe(h.word);
  });

  it('opens with the same strong word every round', { timeout: 60_000 }, () => {
    const a = hint(at('crane'))!;
    expect(a.left).toBe(ANSWERS.length);
    expect(hint(at('zebra'))!.word).toBe(a.word);
  });

  it('always finds the word within six guesses, even among words that differ by one letter', { timeout: 60_000 }, () => {
    for (const answer of ['light', 'might', 'night', 'right', 'sight', 'fight', 'tight', 'eight']) {
      let s = at(answer);
      while (!isOver(s)) s = submit(useHint(s)!)!;
      expect(isWon(s), answer).toBe(true);
    }
    const rng = seededRng(6);
    for (let i = 0; i < 30; i++) {
      let s = newRound(undefined, rng);
      while (!isOver(s)) s = submit(useHint(s)!)!;
      expect(isWon(s)).toBe(true);
    }
    expect(hint(guess(at('crane'), 'crane'))).toBeNull();
    expect(useHint(guess(at('crane'), 'crane'))).toBeNull();
  });
});

describe('isValidState', () => {
  const good = guess(at('crane'), 'slate');
  it.each([
    ['null', null],
    ['an answer not in the list', { ...good, answer: 'xylyl' }],
    ['a guess that isn’t a word', { ...good, guesses: ['abcde'] }],
    ['a guess after the win', { ...good, guesses: ['crane', 'slate'] }],
    ['too many guesses', { ...good, guesses: Array(GUESSES + 1).fill('slate') }],
    ['bad typing', { ...good, current: 'AB' }],
    ['no stats', { ...good, stats: null }],
    ['more wins than games', { ...good, stats: { won: 2, played: 1, streak: 0 } }],
  ])('rejects %s', (_name, s) => {
    expect(isValidState(s)).toBe(false);
  });
});
