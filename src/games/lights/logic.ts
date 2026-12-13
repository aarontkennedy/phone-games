// Lights: a 5 by 5 grid of lights, some on. Tapping a light switches it and the lights
// above, below, left and right of it, on to off and off to on. Turn every light off.
// Each puzzle is made by tapping an all-off grid at random, so it can always be solved.
// Hint works out the fewest taps that finish it, by solving the grid as equations over
// on and off (each light is switched by an odd or even number of taps). Pure functions:
// every move returns a new State, or null if it isn't allowed.
import { shuffle, type Rng } from '../../core/random';

export const SIZE = 5;
const CELLS = SIZE * SIZE;

export interface State {
  /** Which lights are on, by cell (row * SIZE + column). */
  lights: boolean[];
  /** The puzzle as it began, for Restart. */
  start: boolean[];
  moves: number;
  /** The fewest taps that solve the puzzle from the start. */
  fewest: number;
}

/** The cells a tap on `cell` switches: it and the ones above, below, left and right. */
export function switched(cell: number): number[] {
  const r = Math.floor(cell / SIZE);
  const c = cell % SIZE;
  return [
    [r, c],
    [r - 1, c],
    [r + 1, c],
    [r, c - 1],
    [r, c + 1],
  ]
    .filter(([y, x]) => y >= 0 && y < SIZE && x >= 0 && x < SIZE)
    .map(([y, x]) => y * SIZE + x);
}

const bits = (lights: boolean[]): number => lights.reduce((m, on, i) => (on ? m | (1 << i) : m), 0);
const count = (m: number): number => {
  let n = 0;
  for (; m; m &= m - 1) n++;
  return n;
};
const cellsOf = (m: number): number[] => Array.from({ length: CELLS }, (_, i) => i).filter((i) => m & (1 << i));

/**
 * The fewest taps that turn every light off (each tapped once: twice undoes it), or null
 * if no taps can. Gaussian elimination over GF(2): row i says which taps switch light i,
 * and must add up to whether it's on. The 5 by 5 grid leaves 2 free taps, so it checks
 * all 4 answers and keeps the shortest.
 */
export function solve(lights: boolean[]): number[] | null {
  const target = bits(lights);
  // Row i: bits 0-24 are the taps that switch light i (the grid is symmetric), bit 25 is light i.
  const rows = Array.from({ length: CELLS }, (_, i) => switched(i).reduce((m, j) => m | (1 << j), 0) | (target & (1 << i) ? 1 << CELLS : 0));
  const pivots: number[] = []; // pivots[k]: the tap that row k settles
  let k = 0;
  for (let col = 0; col < CELLS && k < CELLS; col++) {
    const p = rows.findIndex((row, i) => i >= k && row & (1 << col));
    if (p < 0) continue;
    [rows[k], rows[p]] = [rows[p], rows[k]];
    for (let i = 0; i < CELLS; i++) if (i !== k && rows[i] & (1 << col)) rows[i] ^= rows[k];
    pivots.push(col);
    k++;
  }
  // A leftover row with no taps but a light on can't be solved.
  if (rows.slice(k).some((row) => row & (1 << CELLS))) return null;
  const free = Array.from({ length: CELLS }, (_, i) => i).filter((i) => !pivots.includes(i));
  let best: number | null = null;
  for (let choice = 0; choice < 1 << free.length; choice++) {
    let taps = 0;
    free.forEach((f, j) => {
      if (choice & (1 << j)) taps |= 1 << f;
    });
    pivots.forEach((col, r) => {
      // The row's own tap is on if its light (after the free taps it depends on) is.
      const rhs = (rows[r] >> CELLS) & 1;
      const others = rows[r] & ~(1 << col) & ((1 << CELLS) - 1);
      if (rhs ^ (count(others & taps) & 1)) taps |= 1 << col;
    });
    if (best === null || count(taps) < count(best)) best = taps;
  }
  return cellsOf(best!);
}

export const allOff = (s: State): boolean => s.lights.every((on) => !on);

/** Taps a light, switching it and its neighbors. */
export function tap(s: State, cell: number): State | null {
  if (allOff(s) || !Number.isInteger(cell) || cell < 0 || cell >= CELLS) return null;
  const lights = s.lights.slice();
  for (const i of switched(cell)) lights[i] = !lights[i];
  return { ...s, lights, moves: s.moves + 1 };
}

/** Back to the puzzle as it began. */
export const restart = (s: State): State => ({ ...s, lights: s.start.slice(), moves: 0 });

/** A light to tap next on the shortest way to all off. */
export function hint(s: State): number | null {
  return allOff(s) ? null : solve(s.lights)![0];
}

/**
 * A new puzzle: random taps on an all-off grid, so it can be solved. It keeps one that
 * takes at least 7 taps, so it's never over in a moment.
 */
export function newGame(rng: Rng = Math.random): State {
  for (;;) {
    const lights = Array<boolean>(CELLS).fill(false);
    for (const cell of shuffle(Array.from({ length: CELLS }, (_, i) => i), rng).slice(0, 7 + Math.floor(rng() * 6)))
      for (const i of switched(cell)) lights[i] = !lights[i];
    const fewest = solve(lights)!.length;
    if (fewest >= 7) return { lights, start: lights.slice(), moves: 0, fewest };
  }
}

export function isValidState(s: unknown): s is State {
  const st = s as State | null;
  const grid = (g: unknown) => Array.isArray(g) && g.length === CELLS && g.every((on) => typeof on === 'boolean');
  return (
    !!st &&
    grid(st.lights) &&
    grid(st.start) &&
    Number.isInteger(st.moves) &&
    st.moves >= 0 &&
    Number.isInteger(st.fewest) &&
    // Only puzzles that can be solved: a hand-edited save might not be.
    solve(st.start)?.length === st.fewest &&
    solve(st.lights) !== null
  );
}
