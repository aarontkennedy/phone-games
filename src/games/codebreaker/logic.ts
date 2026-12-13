// Code Breaker: find a hidden code of 4 pegs, each one of 6 colors (repeats allowed), in
// 8 guesses. After each guess you learn how many pegs are the right color in the right
// place, and how many more are a right color in the wrong place. Hint picks the guess
// that, whatever the answer, leaves the fewest codes still possible (Knuth's method,
// choosing among the codes that could still be right). Pure functions: every action
// returns a new State, or null if it isn't allowed.
import { randomInt, type Rng } from '../../core/random';

export const PEGS = 4;
export const COLORS = 6;
export const GUESSES = 8;

export type Code = number[];

export interface Clue {
  /** Right color, right place. */
  exact: number;
  /** Right color, wrong place (not counting the exact ones). */
  near: number;
}

export interface Guess {
  code: Code;
  clue: Clue;
}

export interface State {
  /** The hidden code: colors 0 to COLORS - 1. */
  secret: Code;
  guesses: Guess[];
  /** The guess being made: a color, or null for an empty slot. */
  current: (number | null)[];
}

/** How a guess scores against a code. */
export function clueFor(secret: Code, guess: Code): Clue {
  let exact = 0;
  const left = Array<number>(COLORS).fill(0);
  const tried = Array<number>(COLORS).fill(0);
  for (let i = 0; i < PEGS; i++) {
    if (secret[i] === guess[i]) exact++;
    else {
      left[secret[i]]++;
      tried[guess[i]]++;
    }
  }
  let near = 0;
  for (let c = 0; c < COLORS; c++) near += Math.min(left[c], tried[c]);
  return { exact, near };
}

const empty = (): (number | null)[] => Array<number | null>(PEGS).fill(null);

export function newGame(rng: Rng = Math.random): State {
  return { secret: Array.from({ length: PEGS }, () => randomInt(COLORS, rng)), guesses: [], current: empty() };
}

export const isWon = (s: State): boolean => s.guesses.some((g) => g.clue.exact === PEGS);
export const isOver = (s: State): boolean => isWon(s) || s.guesses.length >= GUESSES;

/** Puts a color in the first empty slot of the guess. */
export function put(s: State, color: number): State | null {
  const slot = s.current.indexOf(null);
  if (isOver(s) || slot < 0 || !Number.isInteger(color) || color < 0 || color >= COLORS) return null;
  const current = s.current.slice();
  current[slot] = color;
  return { ...s, current };
}

/** Empties one slot of the guess. */
export function clear(s: State, slot: number): State | null {
  if (isOver(s) || s.current[slot] === null || s.current[slot] === undefined) return null;
  const current = s.current.slice();
  current[slot] = null;
  return { ...s, current };
}

/** Empties the last filled slot of the guess (the erase key). */
export function erase(s: State): State | null {
  const filled = s.current.map((c, i) => (c === null ? -1 : i)).filter((i) => i >= 0);
  return filled.length ? clear(s, filled[filled.length - 1]) : null;
}

/** Makes the guess, once every slot is filled. */
export function submit(s: State): State | null {
  if (isOver(s) || s.current.includes(null)) return null;
  const code = s.current as Code;
  return { ...s, guesses: [...s.guesses, { code, clue: clueFor(s.secret, code) }], current: empty() };
}

/** Every possible code, in order. */
const ALL: Code[] = Array.from({ length: COLORS ** PEGS }, (_, n) => Array.from({ length: PEGS }, (_, i) => Math.floor(n / COLORS ** i) % COLORS).reverse());

/** The codes that fit every clue so far. */
export const possible = (s: State): Code[] =>
  ALL.filter((code) => s.guesses.every((g) => {
    const c = clueFor(code, g.code);
    return c.exact === g.clue.exact && c.near === g.clue.near;
  }));

/**
 * The best next guess, and how many codes are still possible. The first guess is two of
 * one color and two of another, the best opening. After that it tries each possible code
 * and keeps the one whose worst answer leaves the fewest codes.
 */
export function hint(s: State): { code: Code; left: number } | null {
  if (isOver(s)) return null;
  const codes = possible(s);
  if (!s.guesses.length) return { code: [0, 0, 1, 1], left: codes.length };
  let best = codes[0];
  let bestWorst = Infinity;
  for (const guess of codes) {
    const groups = new Map<number, number>();
    for (const code of codes) {
      const c = clueFor(code, guess);
      const key = c.exact * 10 + c.near;
      groups.set(key, (groups.get(key) ?? 0) + 1);
    }
    const worst = Math.max(...groups.values());
    if (worst < bestWorst) {
      best = guess;
      bestWorst = worst;
    }
  }
  return { code: best, left: codes.length };
}

/** Puts Hint's guess in the slots, ready to make. */
export function useHint(s: State): State | null {
  const h = hint(s);
  return h ? { ...s, current: h.code.slice() } : null;
}

export function isValidState(s: unknown): s is State {
  const st = s as State | null;
  const color = (c: unknown) => Number.isInteger(c) && (c as number) >= 0 && (c as number) < COLORS;
  const code = (c: unknown) => Array.isArray(c) && c.length === PEGS && c.every(color);
  return (
    !!st &&
    code(st.secret) &&
    Array.isArray(st.guesses) &&
    st.guesses.length <= GUESSES &&
    st.guesses.every((g, i) => {
      if (!g || !code(g.code)) return false;
      const c = clueFor(st.secret, g.code);
      // The clues must be the real ones, and nothing comes after a win.
      return g.clue?.exact === c.exact && g.clue?.near === c.near && (c.exact < PEGS || i === st.guesses.length - 1);
    }) &&
    Array.isArray(st.current) &&
    st.current.length === PEGS &&
    st.current.every((c) => c === null || color(c))
  );
}
