// Euchre for four in two teams: you and North against West and East. 24 cards (9 to ace),
// 5 each, one turned up. Round one: order the dealer to pick up the turned card, making
// its suit trump. Round two: name another suit. The dealer must choose if everyone
// passes (stick the dealer). The maker may go alone. The jack of trump (right bower) is
// highest, then the other jack of the same color (left bower, which counts as trump), then
// A K Q 10 9. Makers score 1 for 3-4 tricks, 2 for all 5, 4 for all 5 alone; held under
// 3 they're euchred and the defenders score 2. First team to 10 wins.
// Pure functions: every action returns a new State, or null if it isn't allowed.
import { SUITS, isCard, newDeck, sameCard, type Card, type Suit } from '../../core/cards';
import { randomInt, shuffle, type Rng } from '../../core/random';
import { SEATS, nextSeat, sortHand, type Play, type Seat } from '../../core/tricks';

export type Level = 'easy' | 'strong';
export type Phase = 'bidding1' | 'bidding2' | 'discard' | 'playing' | 'handOver' | 'gameOver';
export type Team = 0 | 1;

export const GAME_POINTS = 10;

export interface HandResult {
  /** The team that scored, and how much. */
  team: Team;
  points: number;
  /** Tricks the makers took. */
  makerTricks: number;
  euchred: boolean;
}

export interface State {
  level: Level;
  phase: Phase;
  dealer: Seat;
  hands: Card[][];
  /** The undealt cards (plus the dealer's discard). */
  kitty: Card[];
  /** The card turned up for bidding. It stays the same after the dealer picks it up. */
  turned: Card;
  turn: Seat;
  trump: Suit | null;
  maker: Seat | null;
  alone: boolean;
  trick: Play[];
  tricks: number[];
  scores: [number, number];
  last: HandResult | null;
  /** Every card played this hand. Strong players remember them. */
  played: Card[];
}

const clone = (s: State): State => JSON.parse(JSON.stringify(s));
const high = (c: Card) => (c.rank === 1 ? 14 : c.rank);

/** The 24 cards used: 9, 10, jack, queen, king and ace of each suit. */
export const euchreDeck = (): Card[] => newDeck().filter((c) => c.rank === 1 || c.rank >= 9);
export const teamOf = (seat: Seat): Team => (seat % 2) as Team;
export const partnerOf = (seat: Seat): Seat => nextSeat(seat, 2);
export const upcard = (s: State): Card => s.turned;

const SAME_COLOR: Record<Suit, Suit> = { S: 'C', C: 'S', H: 'D', D: 'H' };
export const isRightBower = (c: Card, trump: Suit) => c.rank === 11 && c.suit === trump;
export const isLeftBower = (c: Card, trump: Suit) => c.rank === 11 && c.suit === SAME_COLOR[trump];

/** The suit a card plays as: the left bower belongs to trump. */
export const suitOf = (c: Card, trump: Suit | null): Suit => (trump && isLeftBower(c, trump) ? trump : c.suit);

/** Strength in a trick: trump beats everything, bowers top trump, aces high otherwise. */
export function power(c: Card, trump: Suit, led: Suit): number {
  if (isRightBower(c, trump)) return 200;
  if (isLeftBower(c, trump)) return 199;
  if (c.suit === trump) return 100 + high(c);
  return suitOf(c, trump) === led ? high(c) : 0;
}

/** Seat that sits out when the maker goes alone. */
export const sittingOut = (s: State): Seat | null => (s.alone && s.maker !== null ? partnerOf(s.maker) : null);

/** The next seat to act, skipping a partner who sits out. */
function after(s: State, seat: Seat): Seat {
  const next = nextSeat(seat);
  return next === sittingOut(s) ? nextSeat(next) : next;
}

export function newGame(level: Level = 'strong', rng: Rng = Math.random): State {
  return deal({ level, dealer: 3, scores: [0, 0], last: null }, rng);
}

function deal(base: Pick<State, 'level' | 'dealer' | 'scores' | 'last'>, rng: Rng): State {
  const deck = shuffle(euchreDeck(), rng);
  return {
    ...base,
    phase: 'bidding1',
    hands: SEATS.map((s) => deck.slice(s * 5, s * 5 + 5)),
    kitty: deck.slice(20),
    turned: deck[20],
    turn: nextSeat(base.dealer),
    trump: null,
    maker: null,
    alone: false,
    trick: [],
    tricks: [0, 0, 0, 0],
    played: [],
  };
}

export function pass(s: State, seat: Seat): State | null {
  if (s.turn !== seat || (s.phase !== 'bidding1' && s.phase !== 'bidding2')) return null;
  if (s.phase === 'bidding2' && seat === s.dealer) return null; // stick the dealer
  const n = clone(s);
  if (seat === s.dealer) n.phase = 'bidding2';
  n.turn = nextSeat(seat);
  return n;
}

/** Round one: makes the turned card's suit trump; the dealer picks it up. */
export function orderUp(s: State, seat: Seat, alone = false): State | null {
  if (s.phase !== 'bidding1' || s.turn !== seat) return null;
  const n = choose(clone(s), seat, upcard(s).suit, alone);
  if (sittingOut(n) === n.dealer) return startPlay(n); // the dealer sits out and doesn't pick up
  n.hands[n.dealer].push(n.kitty.shift()!); // the turned card is the first in the kitty
  n.phase = 'discard';
  n.turn = n.dealer;
  return n;
}

/** Round two: names any suit except the one turned down. */
export function callTrump(s: State, seat: Seat, suit: Suit, alone = false): State | null {
  if (s.phase !== 'bidding2' || s.turn !== seat || suit === upcard(s).suit) return null;
  return startPlay(choose(clone(s), seat, suit, alone));
}

function choose(n: State, seat: Seat, suit: Suit, alone: boolean): State {
  n.trump = suit;
  n.maker = seat;
  n.alone = alone;
  return n;
}

/** The dealer, after picking up, puts one card back. */
export function discard(s: State, card: Card): State | null {
  const hand = s.hands[s.dealer];
  const i = hand.findIndex((c) => sameCard(c, card));
  if (s.phase !== 'discard' || i < 0) return null;
  const n = clone(s);
  n.kitty.push(n.hands[n.dealer].splice(i, 1)[0]);
  return startPlay(n);
}

function startPlay(n: State): State {
  n.phase = 'playing';
  n.turn = after(n, n.dealer);
  return n;
}

export const playersIn = (s: State): number => (s.alone ? 3 : 4);

export function legalPlays(s: State, seat: Seat): Card[] {
  if (s.phase !== 'playing' || s.trick.length === playersIn(s) || seat === sittingOut(s)) return [];
  const hand = s.hands[seat];
  if (!s.trick.length) return hand;
  const led = suitOf(s.trick[0].card, s.trump);
  const same = hand.filter((c) => suitOf(c, s.trump) === led);
  return same.length ? same : hand;
}

export function trickWinner(trick: Play[], trump: Suit): Seat {
  const led = suitOf(trick[0].card, trump);
  return trick.reduce((best, p) => (power(p.card, trump, led) > power(best.card, trump, led) ? p : best)).seat;
}

export function play(s: State, seat: Seat, card: Card): State | null {
  if (s.turn !== seat || !legalPlays(s, seat).some((c) => sameCard(c, card))) return null;
  const n = clone(s);
  n.hands[seat].splice(n.hands[seat].findIndex((c) => sameCard(c, card)), 1);
  n.trick.push({ seat, card });
  n.played.push(card);
  if (n.trick.length < playersIn(n)) n.turn = after(n, seat);
  return n;
}

export function collect(s: State): State | null {
  if (s.phase !== 'playing' || s.trick.length !== playersIn(s)) return null;
  const n = clone(s);
  const winner = trickWinner(n.trick, n.trump!);
  n.tricks[winner]++;
  n.trick = [];
  n.turn = winner;
  return n.tricks.reduce((a, b) => a + b, 0) === 5 ? endHand(n) : n;
}

function endHand(n: State): State {
  const makers = teamOf(n.maker!);
  const makerTricks = n.tricks.filter((_, seat) => teamOf(seat as Seat) === makers).reduce((a, b) => a + b, 0);
  const euchred = makerTricks < 3;
  const team: Team = euchred ? ((1 - makers) as Team) : makers;
  const points = euchred ? 2 : makerTricks < 5 ? 1 : n.alone ? 4 : 2;
  n.scores[team] += points;
  n.last = { team, points, makerTricks, euchred };
  n.phase = n.scores[team] >= GAME_POINTS ? 'gameOver' : 'handOver';
  return n;
}

export function nextHand(s: State, rng: Rng = Math.random): State | null {
  if (s.phase !== 'handOver') return null;
  return deal({ level: s.level, dealer: nextSeat(s.dealer), scores: s.scores, last: s.last }, rng);
}

export const winner = (s: State): Team | null => (s.phase === 'gameOver' ? (s.scores[0] >= GAME_POINTS ? 0 : 1) : null);

// --- Computer players ---

/** How good a hand is with `trump` as trump: about 2.5 points per likely trick. */
export function handStrength(hand: Card[], trump: Suit): number {
  let total = 0;
  for (const c of hand) {
    if (isRightBower(c, trump)) total += 3;
    else if (isLeftBower(c, trump)) total += 2.5;
    else if (c.suit === trump) total += { 1: 2, 13: 1.5, 12: 1.2, 10: 1, 9: 0.8 }[c.rank as 1 | 13 | 12 | 10 | 9];
    else if (c.rank === 1) total += 1;
  }
  const trumps = hand.filter((c) => suitOf(c, trump) === trump).length;
  if (trumps >= 2) {
    for (const suit of SUITS) if (suit !== trump && !hand.some((c) => suitOf(c, trump) === suit)) total += 0.5;
  }
  return total;
}

/** A Strong player's view of ordering up: the dealer gains the turned card, helping their team. */
function orderStrength(s: State, seat: Seat): number {
  const up = upcard(s);
  const mine = handStrength(s.hands[seat], up.suit);
  const gift = handStrength([up], up.suit);
  if (seat === s.dealer) return handStrength([...s.hands[seat], up], up.suit) - 0.8; // must discard one
  return teamOf(s.dealer) === teamOf(seat) ? mine + gift * 0.7 : mine - gift * 0.7;
}

export const CALL = 7;
export const ALONE = 10.5; // about five sure tricks

export type Bid = { action: 'pass' } | { action: 'order'; alone: boolean } | { action: 'call'; suit: Suit; alone: boolean };

/** Easy calls loosely and never alone. Strong weighs its hand, the turned card and who's dealing. */
export function chooseBid(s: State, seat: Seat, rng: Rng = Math.random): Bid {
  const easy = s.level === 'easy';
  const threshold = easy ? CALL - 2 + randomInt(4, rng) : CALL;
  if (s.phase === 'bidding1') {
    const strength = orderStrength(s, seat);
    if (strength < threshold) return { action: 'pass' };
    return { action: 'order', alone: !easy && strength >= ALONE };
  }
  const options = SUITS.filter((suit) => suit !== upcard(s).suit);
  const [suit, strength] = options
    .map((x) => [x, handStrength(s.hands[seat], x)] as const)
    .reduce((a, b) => (b[1] > a[1] ? b : a));
  if (strength < threshold && seat !== s.dealer) return { action: 'pass' };
  return { action: 'call', suit, alone: !easy && strength >= ALONE };
}

export interface BidAdvice {
  bid: Bid;
  /** The suit the strength is for: the turned card's in round one, your best other suit in round two. */
  suit: Suit;
  /** The hand's strength with that suit as trump (CALL or more to call, ALONE or more alone). */
  strength: number;
}

/** The best bid by Strong's count (Hint and the Right score), with the numbers behind it. */
export function bidAdvice(s: State, seat: Seat): BidAdvice {
  const bid = chooseBid({ ...s, level: 'strong' }, seat);
  if (s.phase === 'bidding1') return { bid, suit: upcard(s).suit, strength: orderStrength(s, seat) };
  const suit = bid.action === 'call' ? bid.suit : SUITS.filter((x) => x !== upcard(s).suit).reduce((a, b) => (handStrength(s.hands[seat], b) > handStrength(s.hands[seat], a) ? b : a));
  return { bid, suit, strength: handStrength(s.hands[seat], suit) };
}

/** Whether two bids are the same: pass, or order up or call the same suit, alone or not. */
export function sameBid(a: Bid, b: Bid): boolean {
  if (a.action === 'pass' || b.action === 'pass') return a.action === b.action;
  if (a.action !== b.action || a.alone !== b.alone) return false;
  return a.action === 'order' || (b.action === 'call' && a.suit === b.suit);
}

/** Applies a computer player's bid. */
export function applyBid(s: State, seat: Seat, b: Bid): State | null {
  if (b.action === 'pass') return pass(s, seat);
  if (b.action === 'order') return orderUp(s, seat, b.alone);
  return callTrump(s, seat, b.suit, b.alone);
}

/** Weakest first: by strength in this trick, then by rank. */
const byPower = (cards: Card[], trump: Suit, led: Suit) =>
  [...cards].sort((a, b) => power(a, trump, led) - power(b, trump, led) || high(a) - high(b));

/** The dealer's discard: the weakest card, keeping trump and aces, emptying a short suit if it can. */
export function chooseDiscard(s: State): Card {
  const trump = s.trump!;
  const hand = s.hands[s.dealer];
  const side = hand.filter((c) => suitOf(c, trump) !== trump && c.rank !== 1);
  const pool = side.length ? side : hand;
  const count = (suit: Suit) => hand.filter((c) => suitOf(c, trump) === suit).length;
  return [...pool].sort(
    (a, b) => count(a.suit) - count(b.suit) || power(a, trump, a.suit) - power(b, trump, b.suit),
  )[0];
}

/** The best card to play by Strong's rules of thumb, and why (Hint, and Strong's own play). */
export interface PlayAdvice {
  card: Card;
  why: string;
}

/**
 * Strong's play. Leading: as a maker, the right bower or (with two or more trump) the
 * highest trump, to draw out the others'; otherwise an off-suit ace, then the lowest side
 * card. Following: let a partner who is winning with an ace or a high trump (or who can't
 * be beaten, playing last) have the trick; otherwise win as cheaply as possible, or throw
 * the lowest card.
 */
export function playAdvice(s: State, seat: Seat): PlayAdvice {
  const legal = legalPlays(s, seat);
  const trump = s.trump!;
  const isTrump = (c: Card) => suitOf(c, trump) === trump;
  if (legal.length === 1) return { card: legal[0], why: 'It’s the only card you can play.' };

  if (!s.trick.length) {
    const trumps = byPower(legal.filter(isTrump), trump, trump);
    const top = trumps.at(-1);
    if (top && teamOf(s.maker!) === teamOf(seat) && (isRightBower(top, trump) || trumps.length >= 2))
      return { card: top, why: 'Your team picked trump, so lead your highest trump to draw out theirs.' };
    const ace = legal.find((c) => c.rank === 1 && !isTrump(c));
    if (ace) return { card: ace, why: 'An ace in another suit is likely to win before anyone runs out of it.' };
    const side = legal.filter((c) => !isTrump(c));
    if (side.length)
      return { card: [...side].sort((a, b) => high(a) - high(b))[0], why: 'Lead a low card in another suit and keep your trump to win tricks later.' };
    return { card: trumps[0], why: 'You only have trump: lead the lowest.' };
  }

  const led = suitOf(s.trick[0].card, trump);
  const best = s.trick.reduce((a, p) => (power(p.card, trump, led) > power(a.card, trump, led) ? p : a));
  const top = power(best.card, trump, led);
  const winners = byPower(legal.filter((c) => power(c, trump, led) > top), trump, led);
  const lowest = byPower(legal, trump, led)[0];
  const last = s.trick.length === playersIn(s) - 1;
  // Partner has it: last to play, or with the ace of the suit led, or the ace of trump or better.
  if (best.seat === partnerOf(seat) && (last || top === 14 || top >= 114))
    return { card: lowest, why: 'Your partner is winning this trick, so play your lowest card.' };
  if (winners.length) {
    const w = winners[0];
    return {
      card: w,
      why: isTrump(w) && led !== trump ? 'You can’t follow suit, so trump it with your lowest trump that wins.' : 'Win the trick as cheaply as you can.',
    };
  }
  return { card: lowest, why: 'You can’t win this trick, so play your lowest card.' };
}

/** Easy plays any legal card; Strong plays by playAdvice. */
export function chooseCard(s: State, seat: Seat, rng: Rng = Math.random): Card {
  if (s.level === 'easy') {
    const legal = legalPlays(s, seat);
    return legal[randomInt(legal.length, rng)];
  }
  return playAdvice(s, seat).card;
}

/**
 * Your hand in the order to show it. Once trump is picked, all trump (the left bower too)
 * goes at the right, lowest to highest, with the bowers on top; the other suits alternate in
 * color before it. Before then, the usual order.
 */
export function handOrder(hand: Card[], trump: Suit | null): Card[] {
  if (!trump) return sortHand(hand);
  const other = (Object.keys(SAME_COLOR) as Suit[]).filter((x) => x !== trump && x !== SAME_COLOR[trump]);
  const order: Suit[] = [other[0], SAME_COLOR[trump], other[1], trump];
  const rank = (c: Card) => order.indexOf(suitOf(c, trump)) * 1000 + power(c, trump, suitOf(c, trump));
  return [...hand].sort((a, b) => rank(a) - rank(b));
}

export function isValidState(s: unknown): s is State {
  const st = s as State | null;
  const four = (a: unknown) => Array.isArray(a) && a.length === 4;
  const cards = (a: unknown) => Array.isArray(a) && a.every(isCard);
  return (
    !!st &&
    (st.level === 'easy' || st.level === 'strong') &&
    ['bidding1', 'bidding2', 'discard', 'playing', 'handOver', 'gameOver'].includes(st.phase) &&
    SEATS.includes(st.dealer) &&
    SEATS.includes(st.turn) &&
    four(st.hands) &&
    st.hands.every(cards) &&
    cards(st.kitty) &&
    isCard(st.turned) &&
    (st.trump === null || SUITS.includes(st.trump)) &&
    (st.maker === null || SEATS.includes(st.maker)) &&
    typeof st.alone === 'boolean' &&
    Array.isArray(st.trick) &&
    st.trick.every((p) => SEATS.includes(p?.seat) && isCard(p.card)) &&
    four(st.tricks) &&
    Array.isArray(st.scores) &&
    st.scores.length === 2 &&
    cards(st.played) &&
    [...st.hands.flat(), ...st.kitty, ...st.played].every((c) => c.rank === 1 || c.rank >= 9) &&
    new Set([...st.hands.flat(), ...st.kitty, ...st.played].map((c) => `${c.rank}${c.suit}`)).size === 24 &&
    [...st.hands.flat(), ...st.kitty, ...st.played].length === 24
  );
}
