import { describe, expect, it } from 'vitest';
import { CATEGORIES } from '../core/game';
import { games } from './index';
import { makeContainer } from '../test/helpers';

// Names that are, or may be, someone's trademark. Kept conservative on purpose.
// Rules: docs/LEGAL.md. Add to this list; only remove after a real check.
const PROTECTED_NAMES = [
  'yahtzee',
  'tetris',
  'scrabble',
  'boggle',
  'uno',
  'monopoly',
  'rummikub',
  'mahjong titans',
  'candy crush',
  'bejeweled',
  'threes',
  'minesweeper',
  'freecell',
  'wordle',
  'sudoku',
  'connect four',
  'farkle',
  'othello',
  'yatzy',
  'yatz',
  'kalah',
  'kakuro', // Nikoli's name for cross sums
  'numberlink', // Nikoli's name for Link Up's kind of puzzle
  'number link',
  'flow free',
  'lights out', // Tiger Electronics' game: ours is Lights
  'mastermind', // Invicta's game: ours is Code Breaker
  // Arcade games: ours are Block Puzzle, Match Three, Snake, Bricks, Bubble Shooter and Missile Defense.
  'puzzle bobble',
  'bust-a-move',
  'missile command',
  'breakout',
  'arkanoid',
  'block blast',
  'blockudoku',
  'woodoku',
  'nibbles',
  'slither',
  // Proprietary casino table games: don't build them under these names.
  'three card poker',
  'let it ride',
  'caribbean stud',
  'ultimate texas',
  'spanish 21',
];

describe('game registry', () => {
  it('has unique, URL-safe ids', () => {
    const ids = games.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+$/);
    expect(ids, '#/about is the About page').not.toContain('about');
  });

  it('puts every game in a home screen group', () => {
    const ids = CATEGORIES.map((c) => c.id as string);
    for (const g of games) expect(ids, g.id).toContain(g.category);
  });

  it('gives every game a title and description', () => {
    for (const g of games) {
      expect(g.title.trim()).not.toBe('');
      expect(g.description.trim()).not.toBe('');
    }
  });

  it('gives every game a flat SVG icon', () => {
    for (const g of games) {
      const doc = new DOMParser().parseFromString(g.icon, 'image/svg+xml');
      const root = doc.documentElement;
      expect(root.nodeName, g.id).toBe('svg');
      expect(root.getAttribute('aria-hidden'), g.id).toBe('true');
      expect(doc.querySelector('parsererror'), g.id).toBeNull();
      const banned = doc.querySelectorAll(
        'linearGradient, radialGradient, pattern, filter, image, foreignObject, [filter], [opacity]',
      );
      expect(banned, `${g.id} icon is not flat`).toHaveLength(0);
      // Icons are small: text in one would be far under 18px (docs/DESIGN.md, "Readable text").
      expect(doc.querySelectorAll('text'), `${g.id} icon has text`).toHaveLength(0);
    }
  });

  it('gives every game rules a first-time player can follow', () => {
    for (const g of games) {
      const { goal, steps, tips = [], extra = '' } = g.howToPlay;
      expect(goal.trim(), g.id).not.toBe('');
      expect(steps.length, `${g.id} needs at least 3 steps`).toBeGreaterThanOrEqual(3);
      expect(extra, `${g.id}: no emoji (they aren't flat)`).not.toMatch(/\p{Extended_Pictographic}/u);
      for (const line of [goal, ...steps, ...tips]) {
        expect(line.trim(), g.id).not.toBe('');
        expect(line, `${g.id}: no emoji (they aren't flat)`).not.toMatch(/\p{Extended_Pictographic}/u);
      }
    }
  });

  it('uses no protected names in visible text', () => {
    for (const g of games) {
      const { goal, steps, tips = [] } = g.howToPlay;
      const text = [g.title, g.description, goal, ...steps, ...tips].join(' ').toLowerCase();
      for (const name of PROTECTED_NAMES) {
        expect(text, `${g.id} mentions "${name}"`).not.toMatch(new RegExp(`\\b${name}\\b`));
      }
    }
  });

  it.each(games.map((g) => [g.id, g]))('%s loads, mounts and cleans up', async (_id, g) => {
    const module = await g.load();
    const container = makeContainer();
    const unmount = module.mount(container);
    expect(container.children.length).toBeGreaterThan(0);
    // A fresh game has nothing to lose: New starts over without asking.
    container.querySelector<HTMLButtonElement>('[data-new]')?.click();
    expect(document.querySelector('.confirm')).toBeNull();
    unmount();
    expect(container.children).toHaveLength(0);
    // Some games build their first puzzle as they open (Cross Sums takes a moment), and the
    // full test run keeps every core busy, so allow well past the 5 seconds this usually takes.
  }, 30_000);
});
