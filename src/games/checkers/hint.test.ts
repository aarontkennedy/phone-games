import { describe, expect, it } from 'vitest';
import { seededRng } from '../../core/random';
import { advise, legalMoves, move, newGame, type Piece, type State } from './logic';

const sq = (r: number, c: number) => r * 8 + c;
const man = (side: 0 | 1): Piece => ({ side, king: false });
function state(pieces: [number, number, Piece][]): State {
  const board: (Piece | null)[] = Array(64).fill(null);
  for (const [r, c, p] of pieces) board[sq(r, c)] = p;
  return { ...newGame(), board };
}

describe('Checkers Hint', () => {
  it('says a jump is a must, and when it’s the only one', () => {
    const a = advise(state([[5, 2, man(0)], [4, 3, man(1)], [0, 7, man(1)]]))!;
    expect(a.move).toMatchObject({ from: sq(5, 2), path: [sq(3, 4)] });
    expect(a.why).toBe('You have to jump when you can, and this is the only jump.');
  });

  it('crowns a king', () => {
    const a = advise(state([[1, 2, man(0)], [7, 0, man(1)]]))!;
    expect(a.why).toMatch(/It crowns a king/);
  });

  it('has nothing to say once the game is over', () => {
    expect(advise({ ...newGame(), result: 0 })).toBeNull();
  });

  it('always hints a legal move, with a reason, and uses every reason over many games', () => {
    const rng = seededRng(8);
    const seen = new Set<string>();
    const reasons = ['only jump', 'jumps 2', 'leaves you best placed', 'crowns a king', 'doesn’t leave a piece', 'offers a trade', 'gives up a piece', 'back row', 'Looking a few moves ahead'];
    for (let g = 0; g < 12; g++) {
      let s: State | null = newGame('easy');
      for (let step = 0; s && s.result === null && step < 200; step++) {
        const moves = legalMoves(s.board, s.turn);
        if (step % 2 === 0) {
          const a = advise(s)!;
          expect(moves.some((m) => m.from === a.move.from && m.path.join() === a.move.path.join())).toBe(true);
          reasons.filter((r) => a.why.includes(r)).forEach((r) => seen.add(r));
        }
        s = move(s, moves[Math.floor(rng() * moves.length)]);
      }
    }
    expect([...seen].sort()).toEqual([...reasons].sort());
  }, 60_000);
});
