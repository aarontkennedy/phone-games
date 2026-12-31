import { describe, expect, it } from 'vitest';
import { seededRng } from '../../core/random';
import { advise, applyTurn, chooseTurn, newGame, nextHand, type State } from './logic';
import { card, position } from './test-fixtures';

const theirs = '2C 3S 6D 8C 10D JS QC KH 4C 7D';

describe('Gin Rummy Hint', () => {
  it('takes a pile card that lowers your deadwood, and says by how much', () => {
    const a = advise(position(['7H 8H 2D 3D 5S 9C KD QS JC 4S', theirs], '9H'), 0)!;
    expect(a.turn).toEqual({ action: 'pile' });
    expect(a.text).toBe('Take the <b>9 of hearts</b> from the pile: with it, you can bring your deadwood down from 68 to 43.');
  });

  it('draws from the deck when the pile card doesn’t help', () => {
    const a = advise(position(['7H 8H 2D 3D 5S 9C KD QS JC 4S', theirs], 'KS'), 0)!;
    expect(a.turn).toEqual({ action: 'stock' });
    expect(a.text).toMatch(/^<b>Draw from the deck.<\/b> The king of spades wouldn’t lower your deadwood/);
  });

  it('knocks, or goes gin, as soon as it can', () => {
    const knock = advise(position(['2H 3H 4H 5C 5D 5S 9C 9D 9S AC KD', theirs], '6H', { phase: 'discard' }), 0)!;
    expect(knock.turn).toEqual({ action: 'discard', card: card('KD'), knock: true });
    expect(knock.text).toBe('Discard the <b>king of diamonds</b> and knock: that leaves 1 deadwood, 10 or less. Knocking early catches the computer with more.');
    const gin = advise(position(['2H 3H 4H 5C 5D 5S 9C 9D 9S 9H KD', theirs], '6H', { phase: 'discard' }), 0)!;
    expect(gin.text).toMatch(/and knock: every card left is in a meld, so it’s gin/);
  });

  it('has nothing to say when it isn’t your turn to choose', () => {
    expect(advise(position(['7H 8H 2D 3D 5S 9C KD QS JC 4S', theirs], '9H', { turn: 1 }), 0)).toBeNull();
    expect(advise(position(['7H 8H 2D 3D 5S 9C KD QS JC 4S', theirs], '9H', { phase: 'handOver' }), 0)).toBeNull();
  });

  it('always hints a legal play, and uses every reason over many hands', () => {
    const rng = seededRng(6);
    const seen = new Set<string>();
    const reasons = ['Take the', 'Draw from the deck', 'it’s gin', 'and knock', 'the least you can have', 'High cards'];
    let s: State | null = newGame('easy', rng);
    for (let step = 0; step < 4000 && s; step++) {
      if (s.phase === 'gameOver') s = newGame('easy', rng);
      else if (s.phase === 'handOver') s = nextHand(s, rng);
      else if (s.turn === 0) {
        const a = advise(s, 0)!;
        reasons.filter((r) => a.text.includes(r)).forEach((r) => seen.add(r));
        const next = applyTurn(s, 0, a.turn);
        expect(next).not.toBeNull();
        s = next;
      } else s = applyTurn(s, 1, chooseTurn(s, 1, rng));
    }
    expect([...seen].sort()).toEqual([...reasons].sort());
  }, 60_000);
});
