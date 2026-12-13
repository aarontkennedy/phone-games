import { SIZE, type State } from './logic';

/**
 * A tiny puzzle: CAT across the top row and CAR down the first column, sharing the C. The
 * key is the alphabet in order (1 is A, 2 is B, ...), so C is 3, A 1, T 20 and R 18. A is
 * given.
 */
export function tiny(o: Partial<State> = {}): State {
  const numbers = Array<number>(SIZE * SIZE).fill(0);
  numbers[0] = 3;
  numbers[1] = 1;
  numbers[2] = 20;
  numbers[SIZE] = 1;
  numbers[2 * SIZE] = 18;
  const key = ['', ...'abcdefghijklmnopqrstuvwxyz'];
  const guesses = key.map((l, n) => (n === 1 ? l : ''));
  return { numbers, key, guesses, given: [1], ...o };
}
