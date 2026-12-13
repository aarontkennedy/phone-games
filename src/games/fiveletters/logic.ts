// Five Letters: find a hidden 5-letter word in 6 guesses. Each guess must be a real word.
// Each of its letters is marked: in the right place, in the word but somewhere else, or
// not in the word (a letter guessed twice is marked "somewhere else" only as many times as
// the word has it). The hidden word is always an everyday one (words.ts). Hint picks the
// everyday word whose worst outcome leaves the fewest words still fitting every mark,
// preferring one that could be the answer itself.
// Pure functions: every action returns a new State, or null if it isn't allowed.
import { isWord } from '../../core/dictionary';
import { randomInt, type Rng } from '../../core/random';
import { ANSWERS } from './words';

export const LENGTH = 5;
export const GUESSES = 6;

/** Right place, in the word somewhere else, or not in the word. */
export type Mark = 'right' | 'near' | 'out';

export interface Stats {
  won: number;
  played: number;
  streak: number;
}

export interface State {
  answer: string;
  guesses: string[];
  /** The guess being typed. */
  current: string;
  stats: Stats;
}

/** How each letter of a guess is marked against the hidden word. */
export function marks(answer: string, guess: string): Mark[] {
  const out: Mark[] = Array<Mark>(LENGTH).fill('out');
  const left = new Map<string, number>();
  for (let i = 0; i < LENGTH; i++) {
    if (guess[i] === answer[i]) out[i] = 'right';
    else left.set(answer[i], (left.get(answer[i]) ?? 0) + 1);
  }
  for (let i = 0; i < LENGTH; i++) {
    const n = left.get(guess[i]) ?? 0;
    if (out[i] !== 'right' && n > 0) {
      out[i] = 'near';
      left.set(guess[i], n - 1);
    }
  }
  return out;
}

/** The marks as one number (each letter 0, 1 or 2), for grouping words by their marks. */
const markCode = (answer: string, guess: string): number => marks(answer, guess).reduce((n, m) => n * 3 + (m === 'right' ? 2 : m === 'near' ? 1 : 0), 0);

export const isWon = (s: State): boolean => s.guesses.includes(s.answer);
export const isOver = (s: State): boolean => isWon(s) || s.guesses.length >= GUESSES;

export function newRound(stats: Stats = { won: 0, played: 0, streak: 0 }, rng: Rng = Math.random): State {
  return { answer: ANSWERS[randomInt(ANSWERS.length, rng)], guesses: [], current: '', stats };
}

/** Types a letter into the guess. */
export function type(s: State, letter: string): State | null {
  const l = letter.toLowerCase();
  if (isOver(s) || s.current.length >= LENGTH || !/^[a-z]$/.test(l)) return null;
  return { ...s, current: s.current + l };
}

/** Rubs out the last letter typed. */
export const erase = (s: State): State | null => (isOver(s) || !s.current ? null : { ...s, current: s.current.slice(0, -1) });

/** Why the guess can't be made yet, or null if it can. */
export function whyNot(s: State): string | null {
  if (isOver(s)) return 'The round is over.';
  if (s.current.length < LENGTH) return `Type ${LENGTH} letters.`;
  if (!isWord(s.current)) return `${s.current.toUpperCase()} isn’t in the word list.`;
  return null;
}

/** Makes the guess, and scores the round when it ends. */
export function submit(s: State): State | null {
  if (whyNot(s)) return null;
  const next = { ...s, guesses: [...s.guesses, s.current], current: '' };
  if (!isOver(next)) return next;
  const won = isWon(next);
  const stats = { won: s.stats.won + (won ? 1 : 0), played: s.stats.played + 1, streak: won ? s.stats.streak + 1 : 0 };
  return { ...next, stats };
}

/** The everyday words that fit every mark so far. */
export const possible = (s: State): string[] =>
  ANSWERS.filter((w) => s.guesses.every((g) => markCode(w, g) === markCode(s.answer, g)));

/** The best letter mark so far for each letter guessed, for the keyboard. */
export function letterMarks(s: State): Map<string, Mark> {
  const rank: Record<Mark, number> = { out: 0, near: 1, right: 2 };
  const best = new Map<string, Mark>();
  for (const g of s.guesses)
    marks(s.answer, g).forEach((m, i) => {
      const was = best.get(g[i]);
      if (!was || rank[m] > rank[was]) best.set(g[i], m);
    });
  return best;
}

/**
 * The guess whose worst set of marks leaves the fewest of these words: any everyday word,
 * since one that can't be the answer can still rule out more (LIGHT, MIGHT, NIGHT, RIGHT and
 * SIGHT need a word with several of L, M, N, R and S). One that could be the answer wins a tie.
 */
function bestSplit(words: string[]): string {
  if (words.length <= 2) return words[0];
  let best = words[0];
  let bestWorst = Infinity;
  for (const guess of [...words, ...ANSWERS.filter((w) => !words.includes(w))]) {
    const groups = new Map<number, number>();
    let worst = 0;
    for (const w of words) {
      const code = markCode(w, guess);
      const n = (groups.get(code) ?? 0) + 1;
      groups.set(code, n);
      if (n > worst) worst = n;
      if (worst >= bestWorst) break; // no better than one already found
    }
    if (worst < bestWorst) {
      best = guess;
      bestWorst = worst;
    }
  }
  return best;
}

/** The first guess is the same every round, so it's worked out once. */
let opening: string | null = null;

/** The best next guess, and how many everyday words still fit the marks. */
export function hint(s: State): { word: string; left: number } | null {
  if (isOver(s)) return null;
  const words = possible(s);
  const word = s.guesses.length ? bestSplit(words) : (opening ??= bestSplit(ANSWERS.slice()));
  return { word, left: words.length };
}

/** Types Hint's guess in, ready to make. */
export function useHint(s: State): State | null {
  const h = hint(s);
  return h ? { ...s, current: h.word } : null;
}

export function isValidState(s: unknown): s is State {
  const st = s as State | null;
  const count = (n: unknown) => Number.isInteger(n) && (n as number) >= 0;
  return (
    !!st &&
    typeof st.answer === 'string' &&
    ANSWERS.includes(st.answer) &&
    Array.isArray(st.guesses) &&
    st.guesses.length <= GUESSES &&
    st.guesses.every((g, i) => typeof g === 'string' && g.length === LENGTH && isWord(g) && (g !== st.answer || i === st.guesses.length - 1)) &&
    typeof st.current === 'string' &&
    /^[a-z]{0,5}$/.test(st.current) &&
    !!st.stats &&
    count(st.stats.won) &&
    count(st.stats.played) &&
    count(st.stats.streak) &&
    st.stats.won <= st.stats.played
  );
}
