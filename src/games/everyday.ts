// Everyday words: every word in the app's own word lists (Anagrams, Word Ladder, Hangman,
// Word Search and Five Letters), all written for this app, that's also in the full word
// list (so not names, like the planets Word Search hides). Games use them where a word must
// be one most people know: Codeword's grids and Word Chain's words.
import { isWord } from '../core/dictionary';
import { BASES } from './anagrams/words';
import { ANSWERS } from './fiveletters/words';
import { WORDS as HANGMAN } from './hangman/words';
import { COMMON } from './ladder/words';
import { THEMES } from './wordsearch/words';

export const EVERYDAY: ReadonlySet<string> = new Set(
  [...BASES, ...ANSWERS, ...HANGMAN.map((w) => w.toLowerCase()), ...COMMON, ...Object.values(THEMES).flat()].filter(isWord),
);
