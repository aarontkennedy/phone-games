import { describe, expect, it } from 'vitest';
import { BLOCKED, MAX, MIN, makeWords } from './make-words.mjs';

describe('make-words', () => {
  it('keeps plain words of 3 to 16 letters, and drops blocked ones', () => {
    expect([MIN, MAX]).toEqual([3, 16]);
    const long = 'a'.repeat(17);
    expect(makeWords(`at\ncat\r\nsomething\nfuck\nDog\n${long}\ndamn\ncrap\n`)).toEqual(['cat', 'something', 'damn', 'crap']);
  });

  it('blocks slurs and vulgar words, not mild ones like damn and crap', () => {
    expect(BLOCKED.has('fuck')).toBe(true);
    expect(BLOCKED.has('damn')).toBe(false);
    expect(BLOCKED.has('crap')).toBe(false);
  });
});
