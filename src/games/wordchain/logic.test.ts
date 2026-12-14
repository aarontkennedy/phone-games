import { describe, expect, it } from 'vitest';
import { seededRng } from '../../core/random';
import { GOAL, LETTERS, WORDS, bestLetter, canWin, choices, chooseLetter, headingFor, hint, isSafe, isValidState, newGame, nextRound, play, safeLetters, type State } from './logic';

/** Plays letters in turn. */
const letters = (s: State, word: string) => [...word].reduce<State>((t, l) => play(t, l)!, s);

describe('Word Chain words', () => {
  it('are everyday words of 4 or more letters', () => {
    expect(WORDS.size).toBeGreaterThan(1500);
    expect(WORDS.has('table')).toBe(true);
    expect(WORDS.has('cat')).toBe(false); // too short to end a round
    expect(WORDS.has('venus')).toBe(false); // a name, not in the word list
  });

  it('knows a safe chain: the start of a word, but not a whole one', () => {
    expect(isSafe('tab')).toBe(true);
    expect(isSafe('table')).toBe(false);
    expect(isSafe('tabx')).toBe(false);
    expect(isSafe('heavi')).toBe(true); // HEAVIER isn't an everyday word, but it's a word
    expect(isSafe('frien')).toBe(true);
    expect(safeLetters('frien')).toEqual([]); // only FRIEND, which ends the round
    expect(headingFor('tab')).toBe('table');
    expect(headingFor('heavi')).toBe('heavier'); // no everyday word, so any word
    expect(headingFor('heavies')).toBe('heaviest');
  });
});

describe('Word Chain play', () => {
  it('takes turns adding letters', () => {
    const s = letters(newGame(), 'ta');
    expect(s.chain).toBe('ta');
    expect(s.turn).toBe('you');
    expect(play(s, '1')).toBeNull();
    expect(play(s, 'ab')).toBeNull();
  });

  it('ends the round when a letter finishes a word, or leads nowhere', () => {
    const word = letters(newGame(), 'table'); // you: T, B, E
    expect(word.phase).toBe('roundOver');
    expect(word.last).toEqual({ loser: 'you', why: 'word', chain: 'table' });
    expect(word.score).toEqual({ you: 0, computer: 1 });
    expect(play(word, 'a')).toBeNull();
    const dead = letters(newGame(), 'tabx'); // computer: A, X
    expect(dead.last).toEqual({ loser: 'computer', why: 'dead', chain: 'tabx' });
    expect(dead.score).toEqual({ you: 1, computer: 0 });
  });

  it('takes turns to start each round, and ends the game at 3', () => {
    let s = letters(newGame(), 'tabx');
    expect(nextRound(newGame())).toBeNull();
    s = nextRound(s)!;
    expect(s.starter).toBe('computer');
    expect(s.turn).toBe('computer');
    expect(s.chain).toBe('');
    s = { ...s, score: { you: GOAL - 1, computer: 0 } };
    s = letters(s, 'tabx'); // computer starts, you add the X
    expect(s.phase).toBe('roundOver');
    s = nextRound(s)!;
    s = letters(s, 'tabx');
    expect(s.phase).toBe('gameOver');
    expect(s.score.you).toBe(GOAL);
    expect(nextRound(s)).toBeNull();
  });
});

describe('Word Chain computer players', () => {
  it('Strong knows which chains can be won', () => {
    // From a chain one letter short of a word whose only way on finishes it, the player to move loses.
    const trap = [...WORDS].find((w) => safeLetters(w.slice(0, -1)).length === 0 && isSafe(w.slice(0, -1)));
    if (trap) expect(canWin(trap.slice(0, -1), 'you')).toBe(false);
    // You can use any word, so you can force a win when you start, but the computer can't.
    expect(canWin('', 'you')).toBe(true);
    expect(canWin('', 'computer')).toBe(false);
  });

  it('Strong adds a winning letter when there is one', () => {
    const { letter, sure } = bestLetter('', 'you');
    expect(sure).toBe(true);
    expect(canWin(letter, 'computer')).toBe(false);
    const s: State = { ...newGame('strong'), chain: 'a', turn: 'computer' };
    expect(canWin('a' + chooseLetter(s, seededRng(1)), 'you')).toBe(false);
  });

  it('the computer heads for everyday words, while you can use any word', () => {
    expect(choices('h', 'you')).toContain('w'); // HWAN
    expect(choices('h', 'computer')).not.toContain('w');
    for (const l of [...LETTERS].filter((first) => [...WORDS].some((w) => w[0] === first && w.length > 2))) {
      const { letter } = bestLetter(l, 'computer', seededRng(2));
      expect([...WORDS].some((w) => w.startsWith(l + letter))).toBe(true);
    }
    // Once you've gone somewhere no everyday word does, the computer follows.
    expect(choices('heavi', 'computer')).toContain('e');
  });

  it('with no safe letter, finishes a word if it can', () => {
    const stuck = [...WORDS].map((w) => w.slice(0, -1)).find((c) => isSafe(c) && safeLetters(c).length === 0 && WORDS.has(c + 'e'));
    if (stuck) {
      const { letter, sure } = bestLetter(stuck, 'computer');
      expect(WORDS.has(stuck + letter)).toBe(true);
      expect(sure).toBe(false);
    }
    expect(bestLetter('zzz', 'you').sure).toBe(false); // nothing starts ZZZ: any letter
  });

  it('Easy mostly adds a safe letter', () => {
    const rng = seededRng(3);
    const s: State = { ...newGame('easy'), chain: 'ta', turn: 'computer' };
    const picks = Array.from({ length: 200 }, () => chooseLetter(s, rng));
    const safe = picks.filter((l) => isSafe('ta' + l)).length;
    expect(safe).toBeGreaterThan(140);
    expect(safe).toBeLessThan(200);
  });

  it('hints a letter and the word it heads for, only on your turn', () => {
    const h = hint(newGame())!;
    expect(h.word!.startsWith(h.letter)).toBe(true);
    expect(h.sure).toBe(true);
    expect(hint({ ...newGame(), turn: 'computer' })).toBeNull();
    const stuck = [...WORDS].map((w) => w.slice(0, -1)).find((c) => isSafe(c) && safeLetters(c).length === 0);
    if (stuck) expect(hint({ ...newGame(), chain: stuck })!.word).toBeNull();
  });
});

describe('isValidState', () => {
  const over = letters(newGame(), 'table');
  it('accepts games in play and over', () => {
    expect(isValidState(letters(newGame(), 'ta'))).toBe(true);
    expect(isValidState(over)).toBe(true);
  });
  it.each([
    ['null', null],
    ['bad level', { ...newGame(), level: 'hard' }],
    ['bad turn', { ...newGame(), turn: 'west' }],
    ['bad phase', { ...newGame(), phase: 'snack' }],
    ['a score past 3', { ...newGame(), score: { you: 4, computer: 0 } }],
    ['capital letters', { ...newGame(), chain: 'TA' }],
    ['a chain no word starts with, still in play', { ...newGame(), chain: 'tabx' }],
    ['a round over with no ending', { ...over, last: null }],
    ['a game over before anyone reached 3', { ...over, phase: 'gameOver' }],
  ])('rejects %s', (_name, s) => {
    expect(isValidState(s)).toBe(false);
  });
});
