import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow, expectReadableText, expectTouchTargets, failOnErrors } from './helpers';

const GAMES = [
  { id: '2048', title: '2048' },
  { id: 'minesweeper', title: 'Mines' },
  { id: 'solitaire', title: 'Solitaire' },
  { id: 'blackjack', title: 'Blackjack' },
  { id: 'hearts', title: 'Hearts' },
  { id: 'spades', title: 'Spades' },
  { id: 'euchre', title: 'Euchre' },
  { id: 'cribbage', title: 'Cribbage' },
  { id: 'tictactoe', title: 'Tic-Tac-Toe' },
  { id: 'fourinarow', title: 'Four in a Row' },
  { id: 'checkers', title: 'Checkers' },
  { id: 'numberplace', title: 'Number Place' },
  { id: 'freecells', title: 'Free Cells' },
  { id: 'crazyeights', title: 'Crazy Eights' },
  { id: 'hotdice', title: 'Hot Dice' },
  { id: 'gin', title: 'Gin Rummy' },
  { id: 'dominoes', title: 'Dominoes' },
  { id: 'yacht', title: 'Yacht' },
  { id: 'reversi', title: 'Reversi' },
  { id: 'mancala', title: 'Mancala' },
  { id: 'hangman', title: 'Hangman' },
  { id: 'spider', title: 'Spider Solitaire' },
  { id: 'backgammon', title: 'Backgammon' },
  { id: 'dots', title: 'Dots and Boxes' },
  { id: 'gofish', title: 'Go Fish' },
  { id: 'rummy', title: 'Rummy 500' },
  { id: 'chess', title: 'Chess' },
  { id: 'videopoker', title: 'Video Poker' },
  { id: 'holdem', title: 'Texas Hold’em' },
  { id: 'drawpoker', title: 'Five-Card Draw' },
  { id: 'roulette', title: 'Roulette' },
  { id: 'pyramid', title: 'Pyramid' },
  { id: 'baccarat', title: 'Baccarat' },
  { id: 'shutbox', title: 'Shut the Box' },
  { id: 'anagrams', title: 'Anagrams' },
  { id: 'wordsearch', title: 'Word Search' },
  { id: 'ladder', title: 'Word Ladder' },
  { id: 'wordgrid', title: 'Word Grid' },
  { id: 'pegs', title: 'Peg Solitaire' },
  { id: 'crosssums', title: 'Cross Sums' },
  { id: 'codebreaker', title: 'Code Breaker' },
  { id: 'lights', title: 'Lights' },
  { id: 'linkup', title: 'Link Up' },
  { id: 'codeword', title: 'Codeword' },
  { id: 'fiveletters', title: 'Five Letters' },
  { id: 'wordchain', title: 'Word Chain' },
  { id: 'blockpuzzle', title: 'Block Puzzle' },
  { id: 'matchthree', title: 'Match Three' },
  { id: 'snake', title: 'Snake' },
  { id: 'bricks', title: 'Bricks' },
  { id: 'bubbles', title: 'Bubble Shooter' },
  { id: 'missiles', title: 'Missile Defense' },
  { id: 'pig', title: 'Pig' },
  { id: 'liarsdice', title: 'Liar’s Dice' },
  { id: 'craps', title: 'Craps' },
  { id: 'paigow', title: 'Pai Gow Poker' },
];

test.beforeEach(({ page }) => failOnErrors(page));

for (const g of GAMES) {
  test(`${g.title}: Rules opens How to play; the back arrow or Got it closes it`, async ({ page }) => {
    await page.goto(`./#/${g.id}`);
    await expect(page.locator('.game > *')).not.toHaveCount(0);
    const help = page.getByRole('dialog', { name: `How to play ${g.title}` });
    await expect(help).toBeHidden();

    await page.getByRole('button', { name: 'Rules' }).click();
    await expect(help).toBeVisible();
    await expect(help.locator('ol li')).not.toHaveCount(0);
    await expectReadableText(page);
    await expectTouchTargets(page);
    await expectNoHorizontalOverflow(page);
    // The top bar spans the whole width, so list numbers in the margin scroll behind it.
    const [barLeft, barRight, pageLeft, pageRight] = await help.evaluate((el) => {
      const bar = el.querySelector('.help-bar')!.getBoundingClientRect();
      return [bar.left, bar.right, el.getBoundingClientRect().left, el.getBoundingClientRect().left + el.clientWidth];
    });
    expect(barLeft).toBeCloseTo(pageLeft, 0);
    expect(barRight).toBeCloseTo(pageRight, 0);

    await help.getByRole('button', { name: 'Got it' }).click();
    await expect(help).toBeHidden();

    // The back arrow at the top closes it too.
    await page.getByRole('button', { name: 'Rules' }).click();
    await help.getByRole('button', { name: 'Back to the game' }).click();
    await expect(help).toBeHidden();
  });
}
