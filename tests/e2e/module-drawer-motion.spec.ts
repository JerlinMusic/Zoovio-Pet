import { expect, test } from '@playwright/test';

declare global {
  interface Window {
    drawerTransitions: Array<{ name: string; phase: string; compact: boolean }>;
  }
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    // Each motion assertion starts expanded; persistence is covered by the pilot test.
    window.localStorage.removeItem('zoovio.navigation.compact');
    window.drawerTransitions = [];
    for (const phase of ['transitionrun', 'transitionend']) {
      document.addEventListener(phase, event => {
        const e = event as TransitionEvent;
        if (!(e.target instanceof HTMLElement)) return;
        const el = e.target;
        if (el.id !== 'zoovioModuleDrawer' && !el.matches('.module-drawer-docked, .module-drawer-docked + .zoovio-main, .module-drawer-backdrop')) return;
        window.drawerTransitions.push({
          name: e.propertyName, phase,
          compact: el.classList.contains('is-compact') || el.previousElementSibling?.classList.contains('is-compact') || false,
        });
      });
    }
  });
});

test('phone drawer slides in and out, fades the backdrop and restores focus', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await page.goto('/?demo=owner');
  const toggle = page.locator('#toggleModuleDrawerBtn');
  const shell = page.locator('.module-drawer-backdrop');
  const drawer = page.locator('#zoovioModuleDrawer');
  const transitions = () => page.evaluate(() => window.drawerTransitions);

  await toggle.click();
  await expect(drawer).toHaveRole('dialog');
  await expect(drawer.getByRole('searchbox')).toBeFocused();
  await expect.poll(transitions).toEqual(expect.arrayContaining([
    expect.objectContaining({ name: 'transform', phase: 'transitionend' }),
    expect.objectContaining({ name: 'background-color', phase: 'transitionend' }),
  ]));
  await expect(drawer).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)');
  await page.evaluate(() => { window.drawerTransitions = []; });

  await page.keyboard.press('Escape');
  // The backdrop is inert during the exit transition and unmounts when it ends
  // (450 ms fallback); accept either state instead of racing the unmount.
  await expect.poll(async () => await shell.count() === 0 || await shell.getAttribute('inert') !== null).toBe(true);
  await expect(page.getByRole('dialog', { name: 'Navegación modular de Zoovio Pet' })).toHaveCount(0);
  await expect(drawer).toHaveCount(0);
  await expect(toggle).toBeFocused();
  await expect.poll(transitions).toEqual(expect.arrayContaining([
    expect.objectContaining({ name: 'transform', phase: 'transitionend' }),
  ]));

  // The next opening still reaches the interactive state after a quick reversal.
  await toggle.click();
  await page.keyboard.press('Escape');
  await toggle.click();
  await expect(drawer).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)');
  await expect(drawer.getByRole('searchbox')).toBeFocused();
});

test('reduced-motion drawer closes immediately and never animates', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.goto('/?demo=owner');
  const toggle = page.locator('#toggleModuleDrawerBtn');
  const drawer = page.locator('#zoovioModuleDrawer');
  await toggle.click();
  await expect(drawer).toHaveCSS('transition-property', 'none');
  await expect(drawer.getByRole('searchbox')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);
  await expect(toggle).toBeFocused();
  expect(await page.evaluate(() => window.drawerTransitions)).toEqual([]);
});

test('desktop drawer animates without continuously resizing the workspace', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1100, 'Dock desktop exclusivo de escritorio');
  await page.setViewportSize({ width: 1280, height: 840 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await page.goto('/?demo=owner');
  // Establish a deterministic expanded baseline before measuring the transition.
  await page.evaluate(() => window.localStorage.setItem('zoovio.navigation.compact', 'false'));
  await page.reload();
  const dock = page.locator('.module-drawer-docked');
  const drawer = dock.locator('#zoovioModuleDrawer');
  await expect(page.locator('#toggleModuleDrawerBtn')).toHaveAttribute('aria-expanded', 'true');
  const main = page.locator('.module-drawer-docked + .zoovio-main');
  await expect(dock).toHaveCSS('transition-property', 'width');
  await expect(main).toHaveCSS('transition-property', 'margin-left');

  for (const [width, animation] of [
    [72, 'zv-drawer-compact'],
    [256, 'zv-drawer-expand'],
  ] as const) {
    const result = await dock.evaluate(async (shell) => {
      const control = shell.ownerDocument.querySelector<HTMLButtonElement>('#toggleModuleDrawerBtn')!;
      const workspace = shell.nextElementSibling!;
      const widths = new Set<number>();
      const names = new Set<string>();
      await new Promise<void>(resolve => {
        control.click();
        let frames = 0;
        const sample = () => {
          widths.add(Math.round(workspace.getBoundingClientRect().width));
          const drawer = shell.querySelector('aside')!;
          names.add(getComputedStyle(drawer).animationName);
          if (++frames < 15) requestAnimationFrame(sample);
          else resolve();
        };
        requestAnimationFrame(sample);
      });
      return { widths: [...widths], names: [...names] };
    });
    expect(result.widths).toHaveLength(1);
    expect(result.names).toContain(animation);
    await expect(dock).toHaveCSS('width', `${width}px`);
    await expect(main).toHaveCSS('margin-left', `${width}px`);
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await dock.getByRole('button', { name: 'Compactar menú lateral' }).click();
  await expect(drawer).toHaveCSS('animation-name', 'none');
});
