import { describe, expect, it } from 'vitest';
import { seededRng } from '../../core/random';
import { advise, legalPits, move, newGame, type State } from './logic';

const board = (you: number[], yourStore: number, them: number[], theirStore: number) => [...you, yourStore, ...them, theirStore];

describe('Mancala Hint', () => {
  it('opens with the free turn: four seeds, four pits from the store', () => {
    expect(advise(newGame())).toEqual({
      pit: 2,
      why: 'Its last seed lands in your store, so you go again. A pit reaches the store exactly when its seeds match the pits left to go (4 here).',
    });
  });

  it('points out a capture', () => {
    const s = { ...newGame(), board: board([1, 0, 0, 1, 0, 0], 20, [2, 0, 0, 0, 9, 0], 15) };
    expect(advise(s)).toEqual({ pit: 0, why: 'Its last seed lands in an empty pit of yours, so you capture 10 seeds: that seed and everything across from it.' });
  });

  it('says when a move ends the game with you ahead', () => {
    const s = { ...newGame(), board: board([0, 0, 0, 0, 0, 1], 30, [1, 0, 0, 0, 0, 0], 16) };
    expect(advise(s)).toEqual({ pit: 5, why: 'It ends the game with you ahead.' });
  });

  it('has nothing to say once the game is over', () => {
    expect(advise({ ...newGame(), result: 1 })).toBeNull();
  });

  it('always hints a pit you can play, with a reason, and uses every reason over many games', () => {
    const rng = seededRng(2);
    const seen = new Set<string>();
    const reasons = ['go again', 'you capture', 'out of reach', 'Looking a few moves ahead', 'do the least harm'];
    for (let g = 0; g < 6; g++) {
      let s: State | null = newGame('easy');
      for (let step = 0; s && s.result === null; step++) {
        // A hint on every other move: Strong's search is slow under coverage.
        if (step % 2 === g % 2) {
          const a = advise(s)!;
          expect(legalPits(s.board, s.turn)).toContain(a.pit);
          reasons.filter((r) => a.why.includes(r)).forEach((r) => seen.add(r));
        }
        const pits = legalPits(s.board, s.turn);
        s = move(s, pits[Math.floor(rng() * pits.length)]);
      }
    }
    expect([...seen].sort()).toEqual([...reasons].sort());
  }, 60_000);
});
