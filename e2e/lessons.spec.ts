import { expect, test } from '@playwright/test';

async function enterLaboratory(page: import('@playwright/test').Page): Promise<void> {
  await page.goto('/');
  const explorar = page.getByRole('button', { name: /Explorar el laboratorio/ });
  await expect(explorar).toBeVisible();
  await explorar.click();
}

test('abre el modal de lecciones, cambia de materia con carga diferida y navega pestañas', async ({ page }) => {
  await enterLaboratory(page);

  await page.getByTitle('Lecciones y minilaboratorios por materia').click();
  await expect(page.getByText('Lecciones y minilaboratorios')).toBeVisible();

  const subjectTabD = page.getByRole('tab', { name: /D\. Seguridad/i });
  await expect(subjectTabD).toBeVisible();
  await subjectTabD.click();
  await expect(subjectTabD).toHaveAttribute('aria-selected', 'true');

  // Espera a que cargue D1.1 de forma diferida
  await expect(page.getByText('D1.1').first()).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: /Tríada CIA/i })).toBeVisible();

  const labTab = page.getByRole('tab', { name: 'Minilaboratorio evaluable' });
  await labTab.click();
  await expect(labTab).toHaveAttribute('aria-selected', 'true');
  const evalBtn = page.getByRole('button', { name: /Evaluar actividad/i });
  await expect(evalBtn).toBeVisible();
  await evalBtn.click();
  await expect(page.getByText('Puntaje: 0%')).toBeVisible();

  const reviewTab = page.getByRole('tab', { name: 'Errores, repaso y fuentes' });
  await reviewTab.click();
  await expect(reviewTab).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText(/Fuentes primarias/i)).toBeVisible();
});
