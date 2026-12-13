// Word Chain: you and the computer take turns adding a letter to the end of a chain of
// letters. Lose the round by finishing a word of 4 or more letters, or by making a chain
// no word starts with. The words are the app's everyday words (../everyday.ts), so you're
// never caught out by an obscure one. First to win 3 rounds wins. Strong works the game out
// to the end: a letter wins if, whatever the other player adds next, they can be forced to
// lose. Pure functions: every move returns a new State, or null if it isn't allowed.
import { randomInt, type Rng } from '../../core/random';
import { EVERYDAY } from '../everyday';

export type Level = 'easy' | 'strong';
export type Player = 'you' | 'computer';
export type Phase = 'playing' | 'roundOver' | 'gameOver';

/** Shorter words don't end a round: too many chains would end at once. */
export const MIN_WORD = 4;
export const GOAL = 3;
export const LETTERS = 'abcdefghijklmnopqrstuvwxyz';

export interface RoundEnd {
  loser: Player;
  /** 'word': they finished a word; 'dead': no word starts with the chain. */
  why: 'word' | 'dead';
  chain: string;
}

export interface State {
  level: Level;
  chain: string;
  turn: Player;
  /** Who started this round: the next round, the other player does. */
  starter: Player;
  phase: Phase;
  score: Record<Player, number>;
  last: RoundEnd | null;
}

/** The words that end a round, and every start of one. */
export const WORDS: ReadonlySet<string> = new Set([...EVERYDAY].filter((w) => w.length >= MIN_WORD && /^[a-z]+$/.test(w)));
const STARTS: ReadonlySet<string> = new Set([...WORDS].flatMap((w) => Array.from({ length: w.length }, (_, i) => w.slice(0, i + 1))));

export const other = (p: Player): Player => (p === 'you' ? 'computer' : 'you');

/** Whether adding a letter keeps the round going: still the start of a word, and not a whole one. */
export const isSafe = (chain: string): boolean => STARTS.has(chain) && !WORDS.has(chain);

export function newGame(level: Level = 'strong'): State {
  return { level, chain: '', turn: 'you', starter: 'you', phase: 'playing', score: { you: 0, computer: 0 }, last: null };
}

/** Adds a letter for whoever's turn it is, ending the round if it finishes a word or leads nowhere. */
export function play(s: State, letter: string): State | null {
  const l = letter.toLowerCase();
  if (s.phase !== 'playing' || l.length !== 1 || !LETTERS.includes(l)) return null;
  const chain = s.chain + l;
  if (isSafe(chain)) return { ...s, chain, turn: other(s.turn) };
  const winner = other(s.turn);
  const score = { ...s.score, [winner]: s.score[winner] + 1 };
  return { ...s, chain, score, phase: score[winner] >= GOAL ? 'gameOver' : 'roundOver', last: { loser: s.turn, why: WORDS.has(chain) ? 'word' : 'dead', chain } };
}

/** The next round: the other player starts. */
export function nextRound(s: State): State | null {
  if (s.phase !== 'roundOver') return null;
  const starter = other(s.starter);
  return { ...s, chain: '', turn: starter, starter, phase: 'playing' };
}

/** Whether the player about to add a letter to `chain` can force a win. Worked out once per chain. */
const wins = new Map<string, boolean>();
export function canWin(chain: string): boolean {
  let known = wins.get(chain);
  if (known === undefined) {
    known = [...LETTERS].some((l) => isSafe(chain + l) && !canWin(chain + l));
    wins.set(chain, known);
  }
  return known;
}

/** The letters that keep the round going. */
export const safeLetters = (chain: string): string[] => [...LETTERS].filter((l) => isSafe(chain + l));

/** A word the chain is heading for: the shortest, then first in the alphabet. */
export function headingFor(chain: string): string | null {
  let best: string | null = null;
  for (const w of WORDS) if (w.startsWith(chain) && (!best || w.length < best.length || (w.length === best.length && w < best))) best = w;
  return best;
}

/**
 * The letter Strong adds, and whether it's sure to win from there: a winning letter if
 * there is one, otherwise a safe letter (hoping for a mistake), otherwise the letter that
 * finishes a word, so at least the chain spells something.
 */
export function bestLetter(chain: string, rng: Rng = Math.random): { letter: string; sure: boolean } {
  const safe = safeLetters(chain);
  const winning = safe.filter((l) => !canWin(chain + l));
  if (winning.length) return { letter: winning[randomInt(winning.length, rng)], sure: true };
  if (safe.length) return { letter: safe[randomInt(safe.length, rng)], sure: false };
  const ending = [...LETTERS].filter((l) => WORDS.has(chain + l));
  const pool = ending.length ? ending : [...LETTERS];
  return { letter: pool[randomInt(pool.length, rng)], sure: false };
}

/** Easy adds a safe letter most of the time, and now and then any letter at all; Strong plays bestLetter. */
export function chooseLetter(s: State, rng: Rng = Math.random): string {
  if (s.level === 'strong') return bestLetter(s.chain, rng).letter;
  const safe = safeLetters(s.chain);
  if (safe.length && rng() < 0.8) return safe[randomInt(safe.length, rng)];
  return LETTERS[randomInt(LETTERS.length, rng)];
}

/** Hint: a letter to add, the word it heads for, and whether it's sure to win. */
export function hint(s: State, rng: Rng = Math.random): { letter: string; word: string | null; sure: boolean } | null {
  if (s.phase !== 'playing' || s.turn !== 'you') return null;
  const { letter, sure } = bestLetter(s.chain, rng);
  return { letter, word: isSafe(s.chain + letter) ? headingFor(s.chain + letter) : null, sure };
}

export function isValidState(s: unknown): s is State {
  const st = s as State | null;
  const player = (p: unknown) => p === 'you' || p === 'computer';
  const count = (n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= GOAL;
  if (!st || (st.level !== 'easy' && st.level !== 'strong') || !player(st.turn) || !player(st.starter)) return false;
  if (!['playing', 'roundOver', 'gameOver'].includes(st.phase) || !st.score || !count(st.score.you) || !count(st.score.computer)) return false;
  if (typeof st.chain !== 'string' || !/^[a-z]*$/.test(st.chain)) return false;
  // While playing, every chain so far was safe; once over, the round's end says who lost.
  if (st.phase === 'playing') return st.chain === '' || isSafe(st.chain);
  const end = st.last;
  return !!end && player(end.loser) && (end.why === 'word' || end.why === 'dead') && end.chain === st.chain && (st.phase === 'gameOver') === (Math.max(st.score.you, st.score.computer) >= GOAL);
}
