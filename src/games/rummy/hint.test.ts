import { describe, expect, it } from 'vitest';
import { seededRng } from '../../core/random';
import { advise, applyTurn, chooseTurn, newGame, nextHand, type State } from './logic';
import { card, cards, position } from './test-fixtures';

const theirs = '2C 3S 6D 8C 10D JS QC KH 4C 7D 9S AD 5H';

describe('Rummy Hint', () => {
  it('takes a pile card it can meld, and says how many points it adds', () => {
    const a = advise(position(['10H JH QH 2D 4S 6C 8S AC 3D 5D 7S 9C KS', theirs], '9H'), 0)!;
    expect(a).toEqual({ turn: { action: 'pile', index: 0 }, why: 'With it, you can meld 9 more points this turn.' });
  });

  it('draws from the deck when nothing in the pile is worth it', () => {
    expect(advise(position(['10H JH QH 2D 4S 6C 8S AC 3D 5D 7S 9C KS', theirs], 'KD'), 0)!.turn).toEqual({ action: 'stock' });
  });

  it('melds, lays off, and says a card from the pile must be melded', () => {
    const play = { phase: 'play' as const };
    expect(advise(position(['10H JH QH 2D 4S 6C', theirs], '', [], play), 0)).toEqual({
      turn: { action: 'meld', cards: cards('10H JH QH') },
      why: 'Cards you meld score for you; cards still in your hand when the hand ends count against you.',
    });
    expect(advise(position(['KH 2D 4S 6C', theirs], '', ['10H JH QH'], play), 0)!.why).toMatch(/^You can add to any meld on the table/);
    expect(advise(position(['10H JH QH 2D', theirs], '', [], { ...play, mustUse: card('QH') }), 0)!.why).toBe('You took a card from the pile, so it has to be melded this turn.');
  });

  it('throws the card least likely to make a meld', () => {
    const a = advise(position(['2D 3D 6C KS', theirs], '', [], { phase: 'play' }), 0)!;
    expect(a.turn).toEqual({ action: 'discard', card: card('KS') });
    expect(a.why).toBe('It has no pair and no near neighbour in its suit, so it’s the least likely to make a meld. High cards cost the most if the computer goes out first.');
  });

  it('has nothing to say when it isn’t your turn', () => {
    expect(advise(position(['2D 3D 6C KS', theirs], '', [], { turn: 1 }), 0)).toBeNull();
  });

  it('always hints a legal step, and uses every reason over many hands', () => {
    const rng = seededRng(9);
    const seen = new Set<string>();
    const reasons = ['meld 9', 'No card in the pile', 'has to be melded', 'Cards you meld', 'add to any meld', 'no pair', 'least likely', 'High cards'];
    let s: State | null = newGame('easy', rng);
    for (let step = 0; step < 3000 && s; step++) {
      if (s.phase === 'gameOver') s = newGame('easy', rng);
      else if (s.phase === 'handOver') s = nextHand(s, rng);
      else if (s.turn === 0) {
        const a = advise(s, 0)!;
        reasons.filter((r) => a.why.replace(/meld \d+ more/, 'meld 9 more').includes(r)).forEach((r) => seen.add(r));
        const next = applyTurn(s, 0, a.turn);
        expect(next).not.toBeNull();
        s = next;
      } else s = applyTurn(s, 1, chooseTurn(s, 1, rng));
    }
    expect([...seen].sort()).toEqual([...reasons].sort());
  }, 60_000);
});
