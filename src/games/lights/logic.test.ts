import { describe, expect, it } from 'vitest';
import { seededRng } from '../../core/random';
import { SIZE, allOff, hint, isValidState, newGame, restart, solve, switched, tap, type State } from './logic';

const off = () => Array<boolean>(SIZE * SIZE).fill(false);
/** The lights after tapping these cells on an all-off grid. */
function tapped(...cells: number[]): boolean[] {
  const lights = off();
  for (const c of cells) for (const i of switched(c)) lights[i] = !lights[i];
  return lights;
}
const state = (lights: boolean[], fewest = solve(lights)!.length): State => ({ lights, start: lights.slice(), moves: 0, fewest });

describe('Lights rules', () => {
  it('a tap switches the light and the ones above, below, left and right', () => {
    expect(switched(12).sort((a, b) => a - b)).toEqual([7, 11, 12, 13, 17]);
    expect(switched(0).sort((a, b) => a - b)).toEqual([0, 1, 5]); // a corner has two neighbors
    expect(switched(2).sort((a, b) => a - b)).toEqual([1, 2, 3, 7]);
    const s = tap(state(tapped(12)), 12)!;
    expect(allOff(s)).toBe(true);
    expect(s.moves).toBe(1);
  });

  it('won’t tap once every light is off, or off the grid', () => {
    expect(tap(state(off(), 0), 3)).toBeNull();
    expect(tap(state(tapped(4)), -1)).toBeNull();
    expect(tap(state(tapped(4)), 25)).toBeNull();
    expect(tap(state(tapped(4)), 1.5)).toBeNull();
  });

  it('Reset goes back to the puzzle as it began', () => {
    const s = tap(tap(state(tapped(3, 9)), 0)!, 1)!;
    const r = restart(s);
    expect(r.lights).toEqual(tapped(3, 9));
    expect(r.moves).toBe(0);
  });
});

describe('Lights solver', () => {
  it('finds the fewest taps: the ones that made the puzzle, when they’re fewest', () => {
    expect(solve(tapped(0, 12, 24))!.sort((a, b) => a - b)).toEqual([0, 12, 24]);
    expect(solve(off())).toEqual([]);
  });

  it('finds a shorter way than the taps that made it, when there is one', () => {
    // The 5 by 5 grid has taps that change nothing at all: this set is one of them.
    const quiet = [0, 2, 4, 5, 7, 9, 15, 17, 19, 20, 22, 24];
    expect(tapped(...quiet).every((on) => !on)).toBe(true);
    // So tapping all but one of them is the same as tapping that one.
    expect(solve(tapped(...quiet.slice(1)))).toEqual([0]);
  });

  it('says when no taps can turn a grid off', () => {
    const corner = off();
    corner[0] = true;
    expect(solve(corner)).toBeNull();
  });

  it('solves every puzzle it makes, in the fewest taps it says', { timeout: 60_000 }, () => {
    const rng = seededRng(3);
    for (let i = 0; i < 100; i++) {
      const s = newGame(rng);
      expect(s.fewest).toBeGreaterThanOrEqual(7);
      expect(isValidState(s)).toBe(true);
      let t = s;
      for (const c of solve(s.lights)!) t = tap(t, c)!;
      expect(allOff(t)).toBe(true);
      expect(t.moves).toBe(s.fewest);
    }
  });

  it('hints a light on the shortest way from here, and nothing once solved', () => {
    const s = state(tapped(6, 18));
    expect([6, 18]).toContain(hint(s));
    expect(hint(state(off(), 0))).toBeNull();
  });
});

describe('isValidState', () => {
  const good = newGame(seededRng(1));
  it.each([
    ['null', null],
    ['short grid', { ...good, lights: good.lights.slice(1) }],
    ['not booleans', { ...good, lights: good.lights.map(Number) }],
    ['bad moves', { ...good, moves: -1 }],
    ['wrong fewest', { ...good, fewest: good.fewest + 1 }],
    ['can’t be solved', { ...good, lights: [true, ...off().slice(1)] }],
  ])('rejects %s', (_name, s) => {
    expect(isValidState(s)).toBe(false);
  });
});
