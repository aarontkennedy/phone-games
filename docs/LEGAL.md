# Legal standards

Practical rules to keep everything in this app safe to use and publish.
These are conservative guidelines, not legal advice.

## The four kinds of protection

| What | Protected by | Our rule |
|---|---|---|
| Game rules and mechanics (how chess or Hearts plays) | Generally **not** protectable by copyright | Free to implement any classic game. |
| Code, artwork, sounds, fonts, written text | **Copyright** | Use only what we create, or permissively licensed code (see below). |
| Game and product names, logos | **Trademark** | Use generic names (table below). |
| A product's distinctive look and feel | **Trade dress** / copyright in visual expression | Design our own look. Never copy another app's screens, colors, or art. |

## Names

Visible text (titles, descriptions, in-game copy) must use generic names. The test
`src/games/index.test.ts` fails if a game title or description contains a name on its
protected list. Add to that list when you learn of a new one.

| Game | Use | Avoid |
|---|---|---|
| 2048 | 2048 | Threes |
| Minesweeper | Mines | Minesweeper |
| Klondike solitaire | Solitaire, Klondike | Microsoft Solitaire |
| FreeCell | Free Cells | FreeCell |
| Yahtzee | Yacht, Five Dice | Yahtzee, and sound-alikes like Yatzy or Yatz |
| Sudoku | Number Place | Sudoku |
| Connect Four | Four in a Row | Connect Four |
| Farkle | Hot Dice | Farkle (possibly a trademark; kept off to be safe) |
| Othello | Reversi | Othello |
| Kalah (a mancala game) | Mancala | Kalah (an old trade name) |
| Kakuro | Cross Sums | Kakuro (a name tied to the publisher Nikoli, like Sudoku) |
| Numberlink (Nikoli), Flow Free | Link Up | Numberlink and Number Link (Nikoli's name), Flow and Flow Free |
| Lights Out | Lights | Lights Out (Tiger Electronics' toy) |
| Mastermind | Code Breaker (our own colors, numbers and clue marks) | Mastermind, and its board and peg look |
| Wordle | Five Letters (our own colors, marks, words and layout; the guessing game itself, like the TV show Lingo before it, is a genre) | Wordle, and its green and yellow tiles |
| Ghost (a word game) | Word Chain | |
| Codeword | Codeword (a generic puzzle name) | |
| Boggle | Word Grid (our own letter frequencies and rules wording) | Boggle, and its letter cubes |
| Word ladder (Lewis Carroll's "Doublets") | Word Ladder | |
| UNO | Don't build one; Crazy Eights covers it | UNO, and its card design |
| Chess, Checkers, Cribbage, Blackjack, Spades, Hearts, Euchre, Dominoes, Gin Rummy | Same. These are generic. | Brand names of specific apps |
| Roulette, Craps, Pai Gow Poker, Video Poker, Texas Hold'em, Five-Card Draw | Same. These are generic (Pai Gow Poker was never patented or trademarked). | Brand names of specific casinos and machines |
| Proprietary table games | Don't build them under their names; check for live patents before copying their rules | Three Card Poker, Let It Ride, Caribbean Stud, Ultimate Texas Hold'em, Spanish 21 |
| Falling-block puzzles | Don't build one | Tetris (its owners actively enforce its look and name) |
| Block placing puzzles (1010!, Block Blast, Blockudoku) | Block Puzzle (our own pieces, colors and scoring; pieces are placed where you like and never fall, so it isn't a falling-block game) | 1010!, Block Blast, Blockudoku, Woodoku, and their looks |
| Match-three games (Bejeweled, Candy Crush) | Match Three (our own gem shapes, colors and scoring) | Bejeweled, Candy Crush, and their gems and candies |
| Snake (the Nokia phone game and earlier arcade games) | Snake (a generic name for the genre) | Nibbles, Slither.io, and Nokia's look |
| Breakout, Arkanoid | Bricks (our own layouts and look) | Breakout (Atari's), Arkanoid (Taito's), and their looks |
| Bubble shooters (Puzzle Bobble, Bust-a-Move) | Bubble Shooter (a generic name; our own bubble marks, colors and layout) | Puzzle Bobble and Bust-a-Move (Taito's), and their characters and look |
| Missile Command | Missile Defense (our own cities, launcher and look) | Missile Command (Atari's), and its look |

## Code and dependencies

- **Allowed licenses:** MIT, MIT-0, ISC, BSD-2/3-Clause, Apache-2.0, 0BSD, CC0, Unlicense,
  BlueOak, Python-2.0. `npm run licenses` checks every installed package, and CI runs it
  on every push.
- **Never:** GPL, AGPL, LGPL, MPL, SSPL, "non-commercial" (CC-BY-NC), or no license
  at all. For example, the Stockfish chess engine is GPL, so we can't use it. chess.js
  (BSD-2) is fine.
  Our Chess uses neither: its rules, computer player and piece drawings are our own
  (src/games/chess). Most chess piece images online, including Wikimedia's, are
  CC-BY-SA (share-alike), so don't use them. Published perft move counts are facts,
  not code, and are fine to test against.
- **Exceptions** go in `EXCEPTIONS` in `scripts/check-licenses.mjs`, with a reason.
  Only build and test tools can be exceptions, never code that ships to the phone.
- **Code that ships to the phone** (anything bundled into `dist/`) must also be listed,
  with its license text, in `public/THIRD_PARTY_NOTICES.txt`. Right now that's only
  Workbox, which provides offline support.
- **Don't paste code** from other projects, blogs or Stack Overflow. Stack Overflow
  posts are CC-BY-SA, which has share-alike terms. Write it fresh.

## Word lists

- The word games check words against **ENABLE** (public domain; credited in
  public/THIRD_PARTY_NOTICES.txt and on the About page, as its authors ask). Its authors
  also ask that apps not restrict copying the list itself: the notice says it stays in
  the public domain. `scripts/make-words.mjs` builds our copy (3 to 16 letters, slurs and
  vulgar words removed). Newer everyday words it lacks are in src/core/words/extra.txt,
  written for this app.
- Don't use word-frequency or "common words" lists built from Wiktionary or similar
  sources: they're CC-BY-SA (share-alike). The everyday-word lists that pick puzzles
  (src/games/*/words.ts) are written for this app.
- Never use the official Scrabble dictionaries (OSPD, TWL, Collins): they're copyrighted.

## Assets (images, sounds, fonts)

- **Images:** draw everything in code (CSS, SVG, canvas) or generate it with a script in
  `scripts/` (e.g. `make-icons.mjs`). This includes playing cards: card faces use
  standard pips and our own simple court-card designs, never artwork from a commercial
  deck.
- **Fonts:** the phone's system fonts only.
- **Emoji:** not used at all, because they aren't flat (docs/DESIGN.md). Never bundle an
  emoji image set either: those carry their own licenses (e.g. Twemoji is CC-BY).
- **Sounds:** synthesize them with the Web Audio API in code.
- **Anything else** must be CC0 or created by you, logged in the table below with its
  source.

| Asset | Source | License |
|---|---|---|
| App icons (`public/icons/*`) | Generated by `scripts/make-icons.mjs` | Ours |
| Game card icons | Inline SVG in `src/games/icons.ts` | Ours |
| Playing cards and suit shapes | Inline SVG and CSS in `src/core/card-view.ts` and `src/core/cards.css` | Ours |

## Our own code

The repository is public, which GitHub Pages on a free plan requires. `LICENSE`
reserves all rights. GitHub's terms still allow other users to view and fork public
repositories on GitHub, but nothing else.

The About page (`src/about.ts`) shows the same copyright holder and terms to players.
If `LICENSE` changes, update `OWNER`, `YEAR` and the Copyright section there too.

## Privacy

The app makes no network requests besides loading itself, and has no analytics or
tracking. Everything stays in the phone's local storage.

Problem reports and feedback go by email only (`src/report.ts`). When something goes
wrong, the app notes the error, screen and browser in local storage (the last five) and
offers an **Email a report** link. The About page has an **Email feedback** link. Both
open the player's own email app with the message filled in, so they see it before
anything is sent, and the app itself still sends nothing. Never add automatic reporting.
