import { expect, test } from '@playwright/test';

test('two browser contexts persist cookie auth, join rooms, and sync live', async ({ browser }, testInfo) => {
  const ctxA = await browser.newContext();
  const ctxB = await browser.newContext();

  const pageA = await ctxA.newPage();
  const pageB = await ctxB.newPage();

  // Log in Context A with demo owner (alex@tandem.dev)
  await pageA.goto('/login');
  await pageA.getByRole('button', { name: /use demo account/i }).click();
  await expect(pageA.getByRole('heading', { name: 'Web Platform v2' })).toBeVisible({
    timeout: 15_000,
  });

  // Verify httpOnly refresh cookie works on hard reload in Context A
  await pageA.reload();
  await expect(pageA.getByRole('heading', { name: 'Web Platform v2' })).toBeVisible({
    timeout: 15_000,
  });

  // Log in Context B as second workspace member (priya@tandem.dev)
  await pageB.goto('/login');
  await pageB.getByLabel('Email').fill('priya@tandem.dev');
  await pageB.getByLabel('Password').fill('DemoPass123!');
  await pageB.getByRole('button', { name: /^sign in$/i }).click();
  await expect(pageB.getByRole('heading', { name: 'Web Platform v2' })).toBeVisible({
    timeout: 15_000,
  });

  // Verify live presence indicator ("2 viewing")
  await expect(pageA.getByText('2 viewing')).toBeVisible({ timeout: 10_000 });
  await expect(pageB.getByText('2 viewing')).toBeVisible({ timeout: 10_000 });

  // A second tab using the same account must receive changes from the first tab.
  const secondTab = await ctxA.newPage();
  await secondTab.goto(pageA.url());
  await expect(secondTab.getByRole('heading', { name: 'Web Platform v2' })).toBeVisible({ timeout: 15000 });
  await expect(secondTab.getByText('2 viewing')).toBeVisible({ timeout: 10000 });

  // Create a task in Browser A
  const uniqueTitle = `Live Sync Task ${Date.now()}`;
  const todoColumn = pageA.locator('section[aria-label="To Do"]');
  await todoColumn.getByRole('button', { name: /add task/i }).click();
  await todoColumn.getByPlaceholder('Task title...').fill(uniqueTitle);
  await todoColumn.getByRole('button', { name: /^add task$/i }).click();

  // Verify Browser B receives the new task automatically via Socket.io without reloading
  await expect(pageB.getByText(uniqueTitle)).toBeVisible({ timeout: 10_000 });
  await expect(secondTab.getByText(uniqueTitle)).toBeVisible({ timeout: 10_000 });

  const capture = await pageA.screenshot({ path: testInfo.outputPath('board.jpg'), type: 'jpeg', quality: 60, animations: 'disabled' });
  if (process.env.TANDEM_CAPTURE_SCREENSHOT === 'true') {
    const encoded = capture.toString('base64');
    for (let i = 0; i < encoded.length; i += 12000) {
      console.log(`TANDEM_SCREENSHOT_${i / 12000}:${encoded.slice(i, i + 12000)}`);
    }
  }

  // Open the new task in Browser A and post a comment mentioning Priya
  await pageA.getByText(uniqueTitle).click();
  await pageA.getByRole('button', { name: /mention/i }).click();
  await pageA.getByRole('button', { name: /priya nair/i }).click();
  await pageA.getByPlaceholder(/write a comment/i).fill('Please verify this sync @Priya Nair');
  await pageA.getByRole('button', { name: /^comment$/i }).click();

  // Verify Browser B's notification bell lights up live
  await expect(pageB.getByTestId('notification-badge')).toBeVisible({ timeout: 10_000 });

  await ctxA.close();
  await ctxB.close();
});
