/** A game module renders into a container and returns a cleanup function. */
export interface GameModule {
  mount(container: HTMLElement): () => void;
}

/** Rules for the game's How to play screen. Written for a first-time player. */
export interface HowToPlay {
  /** One sentence: how you win. */
  goal: string;
  /** How a turn works, in the order a new player needs it. */
  steps: string[];
  /** Optional strategy hints. */
  tips?: string[];
  /** Optional reference after the tips, as HTML, such as a strategy chart. */
  extra?: string;
}

/** Home screen groups, in the order they appear, and each one's tab. Games are A to Z within a group. */
export const CATEGORIES = [
  { id: 'cards', title: 'Card games', tab: 'Cards' },
  { id: 'casino', title: 'Casino', tab: 'Casino' },
  { id: 'puzzles', title: 'Puzzles', tab: 'Puzzles' },
  { id: 'words', title: 'Words', tab: 'Words' },
  { id: 'board', title: 'Board games', tab: 'Board' },
  { id: 'dice', title: 'Dice and tiles', tab: 'Dice' },
  { id: 'arcade', title: 'Arcade', tab: 'Arcade' },
] as const;

export type Category = (typeof CATEGORIES)[number]['id'];

/** Registry entry shown on the home screen. Games are lazy-loaded on open. */
export interface GameMeta {
  id: string;
  title: string;
  description: string;
  /** Inline flat SVG markup (see src/games/icons.ts). */
  icon: string;
  /** Which home screen group it's listed in. */
  category: Category;
  howToPlay: HowToPlay;
  load: () => Promise<GameModule>;
}
