import { describe, expect, it } from 'vitest';
import { seededRng } from '../../core/random';
import { advise, drop, landingRow, newGame, type State } from './logic';

const play = (cols: number[], s: State = newGame()) => cols.reduce((st, c) => drop(st, c)!, s);

describe('Four in a Row Hint', () => {
  it('takes the middle column on an empty board', () => {
    expect(advise(newGame())).toEqual({ col: 3, why: 'The middle column is part of the most lines, so a disc there helps you most.' });
  });

  it('wins when it can, and blocks the computer’s four', () => {
    expect(advise(play([0, 6, 1, 6, 2, 5]))).toEqual({ col: 3, why: 'Drop here to win: it makes four in a row.' });
    expect(advise(play([0, 6, 1, 6, 5, 6]))!.why).toMatch(/^Block here: the computer would get four in a row/);
  });

  it('has nothing to say once the game is over', () => {
    expect(advise({ ...newGame(), result: 0 })).toBeNull();
  });

  it('always hints an open column, with a reason, and uses every reason over many games', () => {
    const rng = seededRng(5);
    const seen = new Set<string>();
    const reasons = ['to win', 'Block here', 'two ways to win', 'three in a row', 'middle column', 'Looking a few moves ahead', 'Watch the square above'];
    for (let g = 0; g < 15; g++) {
      let s: State | null = newGame('easy');
      while (s && s.result === null) {
        const a = advise(s)!;
        expect(landingRow(s.board, a.col)).toBeGreaterThanOrEqual(0);
        reasons.filter((r) => a.why.includes(r)).forEach((r) => seen.add(r));
        const open = [0, 1, 2, 3, 4, 5, 6].filter((c) => landingRow(s!.board, c) >= 0);
        s = drop(s, open[Math.floor(rng() * open.length)]);
      }
    }
    expect([...seen].sort()).toEqual([...reasons].sort());
  }, 60_000);
});
