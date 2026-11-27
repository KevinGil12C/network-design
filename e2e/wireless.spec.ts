import { expect, test } from '@playwright/test';

test('crea un enlace Wi-Fi y muestra su etiqueta en el lienzo', async ({ page }) => {
  await page.goto('/');

  const explorar = page.getByRole('button', { name: /Explorar el laboratorio/ });
  await expect(explorar).toBeVisible();
  await explorar.click();

  const laptop = page.getByRole('button', { name: 'Laptop', exact: true });
  await laptop.click();
  await laptop.click();

  const origen = page.locator('.react-flow__node').filter({ hasText: 'Laptop1' });
  const destino = page.locator('.react-flow__node').filter({ hasText: 'Laptop2' });
  await origen.locator('[data-handleid="sr"]').dragTo(destino.locator('[data-handleid="tl"]'));

  await expect(page.getByText('Seleccionar interfaces')).toBeVisible();
  await page.getByRole('dialog').getByRole('switch').click();
  await page.getByRole('button', { name: 'Crear enlace' }).click();

  await expect(page.locator('.react-flow__edge-text').filter({ hasText: 'Wi-Fi' })).toBeVisible();
});
