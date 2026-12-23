import { expect, test, type Page } from '@playwright/test';

async function expectHeaderSpacing(page: Page, title: string) {
  const card = page.locator(`.card[aria-labelledby="${title}"]`);
  await expect(card).toBeVisible();
  const box = await card.evaluate(el => {
    const header = el.querySelector(':scope > .bar')!;
    const body = header.nextElementSibling!;
    const actions = Array.from(header.querySelectorAll<HTMLElement>(':scope > .pp-btn, :scope > .controls > .pp-btn')).filter(button => button.getClientRects().length);
    const bounds = el.getBoundingClientRect();
    const rects = actions.map(button => button.getBoundingClientRect());
    return { actions: rects.length, gap: body.getBoundingClientRect().top - Math.max(...rects.map(rect => rect.bottom)), inCard: rects.every(rect => rect.left >= bounds.left - .5 && rect.right <= bounds.right + .5) };
  });
  expect(box.actions, title).toBeGreaterThan(0);
  expect(box.gap, title).toBeGreaterThanOrEqual(9.5);
  expect(box.inCard, title).toBe(true);
}

async function openBySearch(page: Page, query: string, result: RegExp) {
  await page.locator('#headerContextualSearchBtn').click();
  const dialog = page.getByRole('dialog', { name: 'Buscar en Zoovio PET' });
  await dialog.getByRole('textbox').fill(query);
  await dialog.getByRole('button', { name: result }).click();
  await expect(dialog).toHaveCount(0);
}

const reviewWidths = (page: Page) => (page.viewportSize()?.width ?? 1280) < 600 ? [320, 390] : [768, 1280];

test('tutor card actions leave room above alerts, profiles, weight metrics and calendar controls', async ({ page }) => {
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  const widths = reviewWidths(page);
  for (const width of widths) {
    await page.setViewportSize({ width, height: 844 });
    await expectHeaderSpacing(page, 'zpPriorityFeedTitle');
    await expectHeaderSpacing(page, 'zpMultiPetSummaryTitle');
  }
  await openBySearch(page, 'Peso y diario', /^Peso y diario/);
  for (const width of widths) {
    await page.setViewportSize({ width, height: 844 });
    await expectHeaderSpacing(page, 'zpWeightCompTitle');
  }
  await openBySearch(page, 'Calendario y alertas', /^Calendario y alertas/);
  for (const width of widths) {
    await page.setViewportSize({ width, height: 844 });
    await expectHeaderSpacing(page, 'zpCalendarTitle');
  }
});

test('clinic agenda separates its header action from the agenda filters', async ({ page }) => {
  await page.goto('/');
  await page.locator('#launchVetDemoBtn').click();
  for (const width of reviewWidths(page)) {
    await page.setViewportSize({ width, height: 844 });
    await expectHeaderSpacing(page, 'zvDashApptsTitle');
  }
});
