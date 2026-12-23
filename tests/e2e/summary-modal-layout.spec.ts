import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test('health summary export fits with long labels and enlarged mobile text', async ({ page }) => {
  const styles = ['src/index.css', 'src/premium-ui.css']
    .map(path => readFileSync(path, 'utf8').replace(/^\s*@import[^;]*;/gm, '')).join('\n');
  for (const [width, scale] of [[320, 1], [320, 2], [360, 2], [390, 1], [768, 1], [1100, 1]]) {
    await page.setViewportSize({ width, height: 790 });
    await page.setContent(`<style>${styles}dialog{font-size:${scale}em}</style>
      <dialog open class="pp-dialog pp-dialog-wide">
        <fieldset class="summary-sections-fieldset">
          <legend>Selecciona las secciones para incluir en el PDF</legend>
          <div class="summary-sections-grid">
            <label class="wizard-checkbox-row"><input type="checkbox"><span>Identificación y desparasitaciones</span></label>
            <label class="wizard-checkbox-row"><input type="checkbox"><span>SeguimientoclinicoDeEjemploSinSeparadores</span></label>
          </div>
        </fieldset>
      </dialog>`);
    const bounds = await page.getByRole('dialog').evaluate(dialog => {
      const fieldset = dialog.querySelector('fieldset')!;
      const grid = fieldset.querySelector('.summary-sections-grid')!;
      return {
        dialogOverflow: dialog.scrollWidth - dialog.clientWidth,
        gridOverflow: grid.scrollWidth - grid.clientWidth,
        fieldsetOverflow: fieldset.getBoundingClientRect().right - dialog.getBoundingClientRect().right + parseFloat(getComputedStyle(dialog).paddingRight),
      };
    });
    for (const [name, overflow] of Object.entries(bounds)) {
      expect(overflow, `${name}, ${width}px al ${scale * 100}%`).toBeLessThanOrEqual(1);
    }
  }
});
