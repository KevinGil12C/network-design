import { expect, test } from '@playwright/test';

async function enterLaboratory(page: import('@playwright/test').Page): Promise<void> {
  await page.goto('/');
  const explorar = page.getByRole('button', { name: /Explorar el laboratorio/ });
  await expect(explorar).toBeVisible();
  await explorar.click();
}

test('cambia el idioma de la interfaz sin recargar', async ({ page }) => {
  await enterLaboratory(page);
  await page.getByTitle('Cambiar idioma a inglés').click();
  await expect(page.getByTitle('Templates and quick start')).toBeVisible();
  await expect(page.getByText('Ready', { exact: true })).toBeVisible();
});

test('traduce textos heredados de la interfaz al cambiar a inglés', async ({ page }) => {
  await enterLaboratory(page);
  await expect(page.getByText('Selecciona un nodo o enlace para configurar')).toBeVisible();
  await page.getByTitle('Cambiar idioma a inglés').click();
  await expect(page.getByText('Select a node or link to configure')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Devices', exact: true })).toBeVisible();
  await page.getByTitle('VLSM / CIDR calculator').click();
  await expect(page.getByText('VLSM / CIDR / Supernet Calculator')).toBeVisible();
});

test('muestra el dispositivo de un plugin cargado desde JSON', async ({ page }) => {
  await enterLaboratory(page);
  const plugin = page.getByRole('button', { name: 'Vendor X' });
  await expect(plugin).toBeVisible();
  await plugin.click();
  await expect(page.locator('.react-flow__node').filter({ hasText: 'VendorX1' })).toBeVisible();
});

test('sincroniza el workspace entre dos pestañas', async ({ browser }) => {
  const context = await browser.newContext();
  const first = await context.newPage();
  const second = await context.newPage();
  await enterLaboratory(first);
  await second.goto('/');
  await expect(second.getByTitle('Plantillas e inicio rápido')).toBeVisible();

  await first.getByRole('button', { name: 'Laptop', exact: true }).click();
  await expect(second.locator('.react-flow__node').filter({ hasText: 'Laptop1' })).toBeVisible();
  await context.close();
});
