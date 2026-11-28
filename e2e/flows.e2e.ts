import { expect, test, type Page } from '@playwright/test';

const PASSPHRASE = 'correct horse battery staple';
const MODES = ['ECB', 'CBC', 'CTR'] as const;

async function encryptTux(page: Page, mode: (typeof MODES)[number]) {
  await page.goto('/#encrypt');
  await page.getByRole('radio', { name: new RegExp(`^${mode}`) }).click();
  await page.locator('#encrypt-passphrase').fill(PASSPHRASE);
  await page.getByRole('button', { name: `Encrypt with AES-256-${mode}` }).click();
  await expect(page.getByText(`Encrypted with AES-256-${mode}.`)).toBeVisible();
}

for (const mode of MODES) {
  test(`${mode}: encrypt, download the encrypted image, upload it and decrypt`, async ({ page }) => {
    await encryptTux(page, mode);

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download encrypted image (.png)' }).click();
    const encryptedPng = await (await download).path();

    await page.goto('/#decrypt');
    await page.locator('input[accept*=".aes"]').setInputFiles(encryptedPng);
    await page.locator('#decrypt-passphrase').fill(PASSPHRASE);
    await page.getByRole('button', { name: 'Decrypt and verify' }).click();

    await expect(page.getByRole('heading', { name: 'Image recovered, bit for bit' })).toBeVisible();
  });
}

test('"Decrypt it now" carries the passphrase over', async ({ page }) => {
  await encryptTux(page, 'CBC');
  await page.getByRole('button', { name: 'Decrypt it now' }).click();

  await expect(page.locator('#decrypt-passphrase')).toHaveValue(PASSPHRASE);
  await page.getByRole('button', { name: 'Decrypt and verify' }).click();
  await expect(page.getByRole('heading', { name: 'Image recovered, bit for bit' })).toBeVisible();
});

test('work is kept when switching tabs', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await encryptTux(page, 'CTR');
  await page.getByRole('button', { name: 'Compare', exact: true }).click();
  await page.getByRole('button', { name: 'Encrypt', exact: true }).click();

  await expect(page.getByText('Encrypted with AES-256-CTR.')).toBeVisible();
  await expect(page.locator('#encrypt-passphrase')).toHaveValue(PASSPHRASE);
});

test('a wrong passphrase is refused', async ({ page }) => {
  await encryptTux(page, 'CBC');
  await page.getByRole('button', { name: 'Decrypt it now' }).click();
  await page.locator('#decrypt-passphrase').fill('definitely the wrong one');
  await page.getByRole('button', { name: 'Decrypt and verify' }).click();

  await expect(page.getByRole('alert')).toContainText('Could not unlock the AES key');
});

test('the tamper test reports the rejection and the damage', async ({ page }) => {
  await encryptTux(page, 'CBC');
  await page.getByRole('button', { name: 'Decrypt it now' }).click();
  await page.getByRole('button', { name: 'Decrypt and verify' }).click();
  await page.getByText('Tamper test').click();
  await page.getByRole('button', { name: 'Flip one bit and decrypt' }).click();

  await expect(page.getByText('Rejected: the HMAC tag no longer matches')).toBeVisible();
  await expect(page.getByText('17 wrong bytes')).toBeVisible();
});

test('an ordinary picture is refused on the Decrypt screen', async ({ page }) => {
  await page.goto('/#decrypt');
  const sample = await page.request.get('/samples/alice.png');
  await page.locator('input[accept*=".aes"]').setInputFiles({ name: 'alice.png', mimeType: 'image/png', buffer: await sample.body() });

  await expect(page.getByRole('alert')).toContainText('not an encrypted image from this lab');
});

test('Compare shows that only ECB keeps repeated blocks', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await expect(page.getByTestId('panel-ECB')).toContainText('57.4%');
  await expect(page.getByTestId('panel-CBC')).toContainText('0%');
  await expect(page.getByTestId('panel-CTR')).toContainText('0%');
});
