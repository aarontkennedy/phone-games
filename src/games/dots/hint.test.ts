import { describe, expect, it } from 'vitest';
import { seededRng } from '../../core/random';
import { LINES, advise, move, newGame, type State } from './logic';

const draw = (s: State, lines: number[]) => lines.reduce<State>((st, l) => move(st, l)!, s);

describe('Dots and Boxes Hint', () => {
  it('takes a box with three sides drawn', () => {
    const s = { ...draw(newGame(), [0, 4, 20]), turn: 0 as const };
    expect(advise(s)).toEqual({ line: 21, why: 'It draws the last side of a box: the box is yours, and you go again.' });
  });

  it('plays a line that gives nothing away early on', () => {
    expect(advise(newGame())!.why).toMatch(/^It doesn’t draw the third side of any box/);
  });

  it('has nothing to say once the game is over', () => {
    expect(advise({ ...newGame(), result: 'draw' })).toBeNull();
  });

  it('always hints an open line, with a reason, and uses every reason over many games', () => {
    const rng = seededRng(4);
    const seen = new Set<string>();
    const reasons = ['last side of a box', 'third side of any box', 'gives the fewest'];
    for (let g = 0; g < 10; g++) {
      let s: State | null = newGame('easy');
      // A few random lines, then both sides follow the Hint, which reaches the endgame where
      // every line gives boxes away.
      for (let step = 0; s && s.result === null; step++) {
        const a = advise(s)!;
        expect(s.lines[a.line]).toBe(false);
        reasons.filter((r) => a.why.includes(r)).forEach((r) => seen.add(r));
        const open = Array.from({ length: LINES }, (_, i) => i).filter((i) => !s!.lines[i]);
        s = move(s, step < 6 ? open[Math.floor(rng() * open.length)] : a.line);
      }
    }
    expect([...seen].sort()).toEqual([...reasons].sort());
  }, 60_000);
});
