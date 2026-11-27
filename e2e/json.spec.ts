import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('exporta un proyecto JSON y lo importa de nuevo', async ({ page }) => {
  await page.goto('/');

  const explorar = page.getByRole('button', { name: /Explorar el laboratorio/ });
  await expect(explorar).toBeVisible();
  await explorar.click();

  await page.getByTitle('Plantillas e inicio rápido').click();
  await page.getByRole('button', { name: /Red Básica de Casa/ }).click();

  const descarga = page.waitForEvent('download');
  await page.getByTitle('Exportar proyecto JSON').click();
  const archivo = await descarga;

  expect(archivo.suggestedFilename()).toMatch(/\.network-design\.json$/);
  const ruta = await archivo.path();
  expect(ruta).not.toBeNull();
  const contenido = await readFile(ruta as string, 'utf8');
  expect(contenido).toContain('"workspace"');

  await page.getByTitle('Plantillas e inicio rápido').click();
  await page.getByRole('button', { name: 'Empezar en blanco' }).click();
  await expect(page.getByText('Lienzo vacío')).toBeVisible();

  await page.locator('input[type="file"]').setInputFiles({
    name: 'proyecto.network-design.json',
    mimeType: 'application/json',
    buffer: Buffer.from(contenido),
  });

  await expect(page.getByText('Importación completada')).toBeVisible();
  await expect(page.getByText('PC-Estudio', { exact: true }).first()).toBeVisible();
});
