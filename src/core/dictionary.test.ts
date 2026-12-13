import { describe, expect, it } from 'vitest';
import list from './words/enable.txt?raw';
import extra from './words/extra.txt?raw';
import { dictionary, isWord, wordsFrom, wordsIn } from './dictionary';

describe('the word list', () => {
  it('has newer everyday words ENABLE lacks', () => {
    for (const w of ['app', 'apps', 'email', 'emails', 'blog', 'meme', 'selfie', 'online', 'texting', 'podcast', 'zen', 'spam'])
      expect(isWord(w), w).toBe(true);
  });

  it('has words of up to 16 letters, for Word Grid', () => {
    expect(isWord('something')).toBe(true);
    expect(isWord('Everything')).toBe(true);
    expect([...dictionary()].reduce((m, w) => Math.max(m, w.length), 0)).toBe(16);
  });

  it('keeps mild words like damn and crap, but never slurs or vulgar words', () => {
    for (const w of ['damn', 'damned', 'crap', 'crappy']) expect(isWord(w), w).toBe(true);
    for (const w of ['fuck', 'shit', 'cunt', 'whore']) expect(isWord(w), w).toBe(false);
  });

  it('keeps the extra words tidy: lower case, 3 to 16 letters, not already in ENABLE', () => {
    const enable = new Set(wordsIn(list));
    const words = wordsIn(extra);
    expect(words.length).toBeGreaterThan(100);
    expect(new Set(words).size).toBe(words.length);
    for (const w of words) {
      expect(w, w).toMatch(/^[a-z]{3,16}$/);
      expect(enable.has(w), w).toBe(false);
    }
  });

  it('skips blank lines and notes', () => {
    expect(wordsIn('# a note\ncat\n\ndog\n')).toEqual(['cat', 'dog']);
  });

  it('spells words from letters, longest first', () => {
    expect(wordsFrom('pas').slice(0, 3)).toEqual(['asp', 'pas', 'sap']);
    expect(wordsFrom('ppas')).toContain('apps');
  });
});
