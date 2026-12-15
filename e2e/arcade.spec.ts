import { expect, test, type Page } from '@playwright/test';
import { expectNoHorizontalOverflow, expectReadableText, expectTouchTargets, failOnErrors, seedRandom, swipe } from './helpers';

// Browser checks for the arcade games: each fits the phone, reads without glasses, and
// plays, by tapping and by dragging or swiping.

test.beforeEach(async ({ page }) => {
  failOnErrors(page);
  await seedRandom(page);
});

async function expectGoodLayout(page: Page) {
  await expectNoHorizontalOverflow(page);
  await expectTouchTargets(page);
  await expectReadableText(page);
}

/** Everything fits on one screen upright: nothing to scroll to reach the buttons. */
async function expectNoScroll(page: Page) {
  const extra = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
  expect(extra).toBeLessThanOrEqual(0);
}

const status = (page: Page) => page.locator('[data-status]');
const center = async (page: Page, selector: string) => {
  const b = (await page.locator(selector).first().boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};

test('Block Puzzle: place a piece by tapping, and another by dragging', async ({ page }) => {
  await page.goto('./#/blockpuzzle');
  await expectGoodLayout(page);
  await expectNoScroll(page);
  const cell = (await page.locator('.bp-cell').first().boundingBox())!;
  expect(cell.width).toBeGreaterThanOrEqual(26);
  await page.locator('[data-piece="0"]').click();
  await page.locator('[data-cell="27"]').click();
  await expect(page.locator('.bp-cell.ghost')).not.toHaveCount(0);
  await page.locator('.bp-cell.ghost').first().click();
  await expect(page.locator('[data-score]')).not.toHaveText('0');
  const score = Number(await page.locator('[data-score]').textContent());
  // Drag the next piece to the bottom-right area of the board.
  const from = await center(page, '[data-piece="1"]');
  const to = await center(page, '[data-cell="62"]');
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await expect(page.locator('.bp-cell.ghost')).not.toHaveCount(0);
  await page.mouse.up();
  await expect(page.locator('[data-score]')).not.toHaveText(String(score));
  await page.locator('[data-hint]').click();
  await expect(status(page)).toHaveText(/^Hint: /);
  await expectGoodLayout(page);
});

test('Match Three: Hint shows a swap, and tapping its two gems makes it', async ({ page }) => {
  await page.goto('./#/matchthree');
  await expectGoodLayout(page);
  await expectNoScroll(page);
  const cell = (await page.locator('.mt-cell').first().boundingBox())!;
  expect(cell.width).toBeGreaterThanOrEqual(26);
  await page.locator('[data-hint]').click();
  const hinted = page.locator('.mt-cell.hint');
  await expect(hinted).toHaveCount(2);
  await hinted.nth(0).click();
  await hinted.nth(1).click();
  await expect(page.locator('[data-moves]')).toHaveText('29');
  await expect(status(page)).toHaveText(/points/, { timeout: 5000 });
  await expect(page.locator('.mt-cell.pop')).toHaveCount(0, { timeout: 5000 });
  // And a swipe: Hint again, then swipe from one gem toward the other.
  await page.locator('[data-hint]').click();
  const [a, b] = await page.locator('.mt-cell.hint').evaluateAll((els) => els.map((e) => Number((e as HTMLElement).dataset.cell)));
  const dx = (b % 8) - (a % 8);
  const dy = Math.floor(b / 8) - Math.floor(a / 8);
  await swipe(page.locator(`[data-cell="${a}"]`), dx * 40, dy * 40);
  await expect(page.locator('[data-moves]')).toHaveText('28');
  await expectGoodLayout(page);
});

test('Snake: an arrow starts it, a tap on the board pauses, and a swipe steers', async ({ page }) => {
  await page.goto('./#/snake');
  await expectGoodLayout(page);
  await expectNoScroll(page);
  const head = () => page.locator('.sn-cell').evaluateAll((els) => els.findIndex((e) => e.classList.contains('head')));
  const start = await head();
  await page.locator('[data-dir="up"]').click();
  await expect.poll(head).not.toBe(start);
  await page.locator('[data-board]').click();
  await expect(status(page)).toHaveText('Paused. Swipe, or tap an arrow, to go on.');
  const paused = await head();
  await page.waitForTimeout(500);
  expect(await head()).toBe(paused);
  await swipe(page.locator('[data-board]'), -60, 0); // left
  await expect.poll(head).toBeLessThan(paused);
  await expectGoodLayout(page);
});

test('Bricks: a tap launches the ball, and dragging moves the paddle', async ({ page }) => {
  await page.goto('./#/bricks');
  await expectGoodLayout(page);
  await expectNoScroll(page);
  const paddle = async () => (await page.locator('[data-paddle]').boundingBox())!.x;
  const field = (await page.locator('.br-field').boundingBox())!;
  // Drag along the bottom of the field: the paddle follows.
  const before = await paddle();
  await page.mouse.move(field.x + field.width / 2, field.y + field.height - 20);
  await page.mouse.down();
  await page.mouse.move(field.x + 20, field.y + field.height - 20, { steps: 6 });
  await page.mouse.up();
  expect(await paddle()).toBeLessThan(before - 20);
  // A tap launches the ball.
  const ballY = async () => (await page.locator('[data-ball]').boundingBox())!.y;
  const resting = await ballY();
  await page.locator('[data-board]').click();
  await expect.poll(ballY).toBeLessThan(resting - 10);
  await expect(status(page)).toHaveText(/keep the ball up/);
  await page.locator('[data-pause]').click();
  await expect(page.locator('[data-pause]')).toHaveText('Go');
  await expectGoodLayout(page);
});

test('Bubble Shooter: Hint aims, a tap shoots, and the next bubble swaps', async ({ page }) => {
  await page.goto('./#/bubbles');
  await expectGoodLayout(page);
  await expectNoScroll(page);
  const field = (await page.locator('[data-field]').boundingBox())!;
  expect(field.width / 8).toBeGreaterThanOrEqual(26); // a bubble
  const count = () => page.locator('[data-bubbles] .bb-bubble').count();
  const before = await count();
  await page.locator('[data-hint]').click();
  await expect(status(page)).toHaveText(/^Hint: /);
  if ((await status(page).textContent())!.includes('swap')) await page.locator('[data-swap]').click();
  await page.locator('[data-shoot]').click();
  await expect(page.locator('[data-shoot]')).toBeEnabled();
  await expect.poll(count).not.toBe(before);
  // Tap high on the board: aims there and shoots.
  const after = await count();
  await page.mouse.click(field.x + field.width * 0.2, field.y + field.height * 0.6);
  await expect(page.locator('[data-shoot]')).toBeEnabled();
  await expect.poll(count).not.toBe(after);
  const next = await page.locator('[data-swap]').getAttribute('aria-label');
  await page.locator('[data-swap]').click();
  await expect(page.locator('[data-swap]')).not.toHaveAttribute('aria-label', next!);
  await expectGoodLayout(page);
});

test('Missile Defense: a tap starts the wave, and taps send shots that burst', async ({ page }) => {
  await page.goto('./#/missiles');
  await expectGoodLayout(page);
  await expectNoScroll(page);
  const field = (await page.locator('[data-field]').boundingBox())!;
  await page.mouse.click(field.x + field.width / 2, field.y + field.height / 3);
  await expect(status(page)).toHaveText(/tap the sky/);
  const shots = Number(await page.locator('[data-shots]').textContent());
  await page.mouse.click(field.x + field.width * 0.3, field.y + field.height * 0.3);
  await expect(page.locator('[data-shots]')).toHaveText(String(shots - 1));
  await expect(page.locator('.ms-blast')).not.toHaveCount(0);
  await expect(page.locator('.ms-rocket')).not.toHaveCount(0, { timeout: 5000 });
  await page.locator('[data-pause]').click();
  await expect(page.locator('[data-pause]')).toHaveText('Go');
  await expectGoodLayout(page);
});

for (const size of [
  { name: 'iPhone SE', width: 375, height: 667 },
  { name: 'small Android', width: 360, height: 640 },
]) {
  for (const id of ['bricks', 'bubbles', 'missiles']) {
    test(`${id} fits on one screen on a ${size.name}`, async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto(`./#/${id}`);
      await expectNoScroll(page);
      await expectGoodLayout(page);
    });
  }
}
