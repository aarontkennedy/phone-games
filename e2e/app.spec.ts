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

test('home groups the games, and shows the most played once you’ve played', async ({ page }) => {
  await page.goto('./');
  const groups = page.locator('.home-group h2');
  await expect(groups).toHaveText(['Card games', 'Casino', 'Puzzles', 'Words', 'Board games', 'Dice and tiles', 'Arcade']);
  await expectNoHorizontalOverflow(page);
  await expectReadableText(page);

  await page.locator('a[href="#/yacht"]').first().click();
  await page.getByRole('link', { name: 'Back to games' }).click();
  await expect(groups.first()).toHaveText('Most played');
  await expect(page.locator('[aria-labelledby="group-most-played"] .game-card')).toHaveText([/Yacht/]);
});

test('home shows one kind of game at a time from its button, and remembers it', async ({ page }) => {
  await page.goto('./');
  const tabs = page.getByRole('navigation', { name: 'Kinds of game' }).getByRole('button');
  await expect(tabs).toHaveText(['All', 'Cards', 'Casino', 'Puzzles', 'Words', 'Board', 'Dice', 'Arcade']);
  await expect(tabs.first()).toHaveAttribute('aria-pressed', 'true');
  await tabs.getByText('Words').click();
  await expect(tabs.getByText('Words')).toHaveAttribute('aria-pressed', 'true');
  const shown = page.locator('.game-card:visible');
  await expect(shown).toHaveText(['Anagrams', 'Codeword', 'Five Letters', 'Hangman', 'Word Chain', 'Word Grid', 'Word Ladder', 'Word Search'].map((t) => new RegExp(t)));
  await expectNoHorizontalOverflow(page);
  await expectTouchTargets(page);
  await expectReadableText(page);
  await page.reload();
  await expect(tabs.getByText('Words')).toHaveAttribute('aria-pressed', 'true');
  await expect(shown).toHaveCount(8);
});

test('home tabs stay at the top while the games scroll', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => window.scrollTo(0, 2000));
  await expect.poll(() => page.evaluate(() => document.querySelector('.home-tabs')!.getBoundingClientRect().top)).toBe(0);
  await page.getByRole('button', { name: 'Dice' }).click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0); // back to the top of the new list
});

test('New asks before throwing away a game in progress', async ({ page }) => {
  await page.goto('./#/tictactoe');
  await page.locator('[data-cell="4"]').click();
  await page.locator('[data-new]').click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('Start a new game?');
  await expectReadableText(page);
  await expectTouchTargets(page);
  await dialog.getByRole('button', { name: 'Keep playing' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('[data-cell="4"]')).toHaveAttribute('aria-label', /: X$/);
  await page.locator('[data-new]').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'New game' }).click();
  await expect(page.locator('[data-cell="4"]')).not.toHaveAttribute('aria-label', /: X$/);
});

test('home lists every game', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Games', exact: true })).toBeVisible();
  for (const g of GAMES) await expect(page.locator(`a[href="#/${g.id}"]`).first()).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await expectTouchTargets(page);
  await expectReadableText(page);
});

for (const width of [320, 375, 390]) {
  test(`home: every game name fits inside its tile at ${width}px wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('./');
    const overflowing = await page.locator('.game-card:visible').evaluateAll((cards) =>
      cards
        .filter((card) => {
          const title = card.querySelector('.game-title')!;
          const range = document.createRange();
          range.selectNodeContents(title);
          const text = range.getBoundingClientRect();
          const box = card.getBoundingClientRect();
          return title.scrollWidth > title.clientWidth + 1 || text.right > box.right - 1 || text.left < box.left + 1;
        })
        .map((card) => card.querySelector('.game-title')!.textContent),
    );
    expect(overflowing).toEqual([]);
  });
}

test('Share offers text and email when the browser has no share sheet', async ({ page }) => {
  await page.addInitScript(() => {
    delete (Navigator.prototype as { share?: unknown }).share;
  });
  await page.goto('./');
  await page.getByRole('button', { name: 'Share' }).click();
  const text = page.getByRole('link', { name: 'Send a text' });
  await expect(text).toBeVisible();
  await expect(text).toHaveAttribute('href', /^sms:\?&body=/);
  await expect(page.getByRole('link', { name: 'Send an email' })).toHaveAttribute('href', /^mailto:/);
  await expectNoHorizontalOverflow(page);
  await expectTouchTargets(page);
  await expectReadableText(page);
});

for (const g of GAMES) {
  test(`${g.title}: opens, fits the screen, and goes back`, async ({ page }) => {
    await page.goto('./');
    await page.locator(`a[href="#/${g.id}"]`).click();
    await expect(page.getByRole('heading', { name: g.title })).toBeVisible();
    await expect(page.locator('.game > *')).not.toHaveCount(0);
    await expectNoHorizontalOverflow(page);
    await expectTouchTargets(page);
    await expectReadableText(page);

    // Thumb-friendly order: stats at the top, then the board, then the controls.
    const board = (await page.locator('.board-frame').boundingBox())!;
    const stats = (await page.locator('.stats').boundingBox())!;
    expect(stats.y + stats.height).toBeLessThanOrEqual(board.y + 1);
    const controls = page.locator('.controls');
    if (await controls.count()) {
      const box = (await controls.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(board.y + board.height - 1);
    }

    await page.getByRole('link', { name: 'Back to games' }).click();
    await expect(page.getByRole('heading', { name: 'Games', exact: true })).toBeVisible();
  });
}

for (const scheme of ['light', 'dark'] as const) {
  test(`follows the phone's ${scheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('./');
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bg).toBe(scheme === 'light' ? 'rgb(243, 245, 244)' : 'rgb(14, 19, 18)');
  });
}
