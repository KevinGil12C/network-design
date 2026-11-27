import { expect, test } from '@playwright/test';

test('carga una plantilla, envía un ping y muestra el monitor', async ({ page }) => {
  await page.goto('/');

  const explorar = page.getByRole('button', { name: /Explorar el laboratorio/ });
  await expect(explorar).toBeVisible();
  await explorar.click();

  await page.getByTitle('Plantillas e inicio rápido').click();
  await page.getByRole('button', { name: /Red Básica de Casa/ }).click();

  await page.getByTitle('Enviar Ping / PDU').click();
  await page.getByText('PC-Estudio', { exact: true }).first().click();
  await page.getByText('Impresora-Casa', { exact: true }).first().click();

  await page.getByTitle('Monitor de Paquetes y Ping').click();

  await expect(page.getByRole('button', { name: 'Paquetes' })).toBeVisible();
  await expect(page.getByRole('table')).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Estado' })).toBeVisible();
});
