// Codeword: a crossword grid with no clues, where every letter has been swapped for a
// number from 1 to 26 (each number always the same letter). Two letters are given; work
// out the rest. Each puzzle is built by fitting everyday words across one another on an
// 7 by 7 grid; a word only goes where it adds no other run of letters, so every run of two
// or more letters across or down is a word. Solved when every number has a letter and
// every run spells a real word. Pure functions: every action returns a new State, or null
// if it isn't allowed.
import { isWord } from '../../core/dictionary';
import { randomInt, shuffle, type Rng } from '../../core/random';
import { EVERYDAY } from '../everyday';

export const SIZE = 7;
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz';

export interface State {
  /** The number in each square (1 to 26), or 0 for a black square. */
  numbers: number[];
  /** The letter each number stands for, by number (index 0 is unused). */
  key: string[];
  /** Your letter for each number ('' for none yet), by number. */
  guesses: string[];
  /** Numbers whose letter was given or hinted: they can't be changed. */
  given: number[];
}

/** Each run of two or more squares across or down: its squares in order. */
export function runs(numbers: number[]): number[][] {
  const out: number[][] = [];
  for (const down of [false, true]) {
    for (let i = 0; i < SIZE; i++) {
      let run: number[] = [];
      for (let j = 0; j <= SIZE; j++) {
        const [r, c] = down ? [j, i] : [i, j];
        const cell = r * SIZE + c;
        if (j < SIZE && numbers[cell]) run.push(cell);
        else {
          if (run.length >= 2) out.push(run);
          run = [];
        }
      }
    }
  }
  return out;
}

type Grid = string[];

/** Whether `word` can go at (r, c) going across or down, and how many letters it would cross. */
function fit(grid: Grid, word: string, r: number, c: number, down: boolean): number {
  const at = (i: number) => (down ? [r + i, c] : [r, c + i]);
  const cell = (y: number, x: number) => (y >= 0 && y < SIZE && x >= 0 && x < SIZE ? grid[y * SIZE + x] : '');
  const [er, ec] = at(word.length - 1);
  if (r < 0 || c < 0 || er >= SIZE || ec >= SIZE) return -1;
  // Nothing just before or after it, or it would run into another word.
  const [br, bc] = at(-1);
  const [ar, ac] = at(word.length);
  if (cell(br, bc) || cell(ar, ac)) return -1;
  let crossings = 0;
  for (let i = 0; i < word.length; i++) {
    const [y, x] = at(i);
    const here = grid[y * SIZE + x];
    if (here) {
      if (here !== word[i]) return -1;
      crossings++;
    } else {
      // A new letter mustn't touch another beside it, or it would make a run that isn't a word.
      const [s1, s2] = down ? [cell(y, x - 1), cell(y, x + 1)] : [cell(y - 1, x), cell(y + 1, x)];
      if (s1 || s2) return -1;
    }
  }
  return crossings === word.length ? -1 : crossings;
}

function place(grid: Grid, word: string, r: number, c: number, down: boolean): Grid {
  const next = grid.slice();
  for (let i = 0; i < word.length; i++) next[(down ? r + i : r) * SIZE + (down ? c : c + i)] = word[i];
  return next;
}

/** The everyday words short enough for the grid. */
const POOL = [...EVERYDAY].filter((w) => w.length >= 3 && w.length <= SIZE && /^[a-z]+$/.test(w));

/** Fits words across one another until the grid is full enough. */
function build(rng: Rng): Grid {
  const first = shuffle(POOL.filter((w) => w.length >= 6), rng)[0];
  let grid: Grid = place(Array<string>(SIZE * SIZE).fill(''), first, randomInt(SIZE, rng), 0, false);
  const used = new Set([first]);
  // Stop once 300 words in a row have found nowhere to go: the grid is about as full as it gets.
  for (let tries = 0, missed = 0; tries < 2000 && missed < 300; tries++, missed++) {
    const word = POOL[randomInt(POOL.length, rng)];
    if (used.has(word)) continue;
    let best: [number, number, boolean][] = [];
    let most = 0;
    // Only spots where one of its letters lands on the same letter already in the grid.
    const tried = new Set<string>();
    for (let i = 0; i < word.length; i++)
      for (let cell = 0; cell < SIZE * SIZE; cell++) {
        if (grid[cell] !== word[i]) continue;
        const [y, x] = [Math.floor(cell / SIZE), cell % SIZE];
        for (const down of [false, true]) {
          const [r, c] = down ? [y - i, x] : [y, x - i];
          const spot = `${r},${c},${down}`;
          if (tried.has(spot)) continue;
          tried.add(spot);
          const n = fit(grid, word, r, c, down);
          if (n > most) [best, most] = [[[r, c, down]], n];
          else if (n === most && n > 0) best.push([r, c, down]);
        }
      }
    if (!best.length) continue;
    const [r, c, down] = best[randomInt(best.length, rng)];
    grid = place(grid, word, r, c, down);
    used.add(word);
    missed = 0;
  }
  return grid;
}

export function newGame(rng: Rng = Math.random): State {
  for (;;) {
    const grid = build(rng);
    const letters = new Set(grid.filter(Boolean));
    const filled = grid.filter(Boolean).length;
    // Enough words and letters that it takes some working out.
    if (letters.size < 16 || filled < SIZE * SIZE * 0.5) continue;
    const order = shuffle([...ALPHABET], rng);
    const key = ['', ...order];
    const numberOf = (l: string) => key.indexOf(l);
    const numbers = grid.map((l) => (l ? numberOf(l) : 0));
    // Give the two letters that appear most, so there's somewhere to start.
    const counts = [...letters].map((l) => [numberOf(l), grid.filter((g) => g === l).length]).sort((a, b) => b[1] - a[1]);
    const given = counts.slice(0, 2).map(([n]) => n);
    const guesses = key.map((l, n) => (given.includes(n) ? l : ''));
    return { numbers, key, guesses, given };
  }
}

/** The numbers used in the grid, in order. */
export const usedNumbers = (s: State): number[] => [...new Set(s.numbers.filter(Boolean))].sort((a, b) => a - b);

/** The letter shown in a square: your guess for its number, or ''. */
export const letterAt = (s: State, cell: number): string => s.guesses[s.numbers[cell]] ?? '';

/** Every run spells a real word, and every number has a letter. */
export function isSolved(s: State): boolean {
  if (usedNumbers(s).some((n) => !s.guesses[n])) return false;
  return runs(s.numbers).every((run) => isWord(run.map((cell) => letterAt(s, cell)).join('')));
}

/** Puts a letter on a number. A letter can stand for one number only: it moves from any other. */
export function assign(s: State, n: number, letter: string): State | null {
  const l = letter.toLowerCase();
  if (isSolved(s) || !usedNumbers(s).includes(n) || s.given.includes(n) || !/^[a-z]$/.test(l)) return null;
  const elsewhere = s.guesses.indexOf(l);
  if (elsewhere > 0 && s.given.includes(elsewhere)) return null;
  const guesses = s.guesses.map((g, i) => (i === n ? l : i === elsewhere ? '' : g));
  return { ...s, guesses };
}

/** Takes the letter off a number. */
export function clear(s: State, n: number): State | null {
  if (isSolved(s) || s.given.includes(n) || !s.guesses[n]) return null;
  return { ...s, guesses: s.guesses.map((g, i) => (i === n ? '' : g)) };
}

/**
 * Gives a number's letter: the one asked about if it isn't right yet, otherwise the most
 * used number that isn't. Any guess using that letter elsewhere is taken off.
 */
export function hint(s: State, wanted = 0): { state: State; number: number } | null {
  if (isSolved(s)) return null;
  const wrong = usedNumbers(s).filter((n) => s.guesses[n] !== s.key[n]);
  const count = (n: number) => s.numbers.filter((x) => x === n).length;
  const n = wrong.includes(wanted) ? wanted : [...wrong].sort((a, b) => count(b) - count(a) || a - b)[0];
  const letter = s.key[n];
  const guesses = s.guesses.map((g, i) => (i === n ? letter : g === letter ? '' : g));
  return { state: { ...s, guesses, given: [...s.given, n] }, number: n };
}

export function isValidState(s: unknown): s is State {
  const st = s as State | null;
  if (!st || !Array.isArray(st.numbers) || st.numbers.length !== SIZE * SIZE || !st.numbers.every((n) => Number.isInteger(n) && n >= 0 && n <= 26)) return false;
  if (!Array.isArray(st.key) || st.key.length !== 27 || st.key[0] !== '' || [...st.key.slice(1)].sort().join('') !== ALPHABET) return false;
  if (!Array.isArray(st.guesses) || st.guesses.length !== 27 || !st.guesses.every((g) => g === '' || /^[a-z]$/.test(g))) return false;
  const placed = st.guesses.filter(Boolean);
  if (new Set(placed).size !== placed.length) return false;
  if (!Array.isArray(st.given) || !st.given.every((n) => Number.isInteger(n) && st.numbers.includes(n) && st.guesses[n] === st.key[n])) return false;
  // The grid as built spells real words.
  return runs(st.numbers).every((run) => isWord(run.map((cell) => st.key[st.numbers[cell]]).join('')));
}
