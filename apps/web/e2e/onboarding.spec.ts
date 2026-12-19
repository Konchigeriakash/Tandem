import { expect, test } from '@playwright/test';

test('new user creates a workspace without a slug and keeps analytics after reload', async ({ page }) => {
  const unique = Date.now();
  await page.goto('/register');
  await page.getByLabel('Full name').fill('Local onboarding fixture');
  await page.getByLabel('Email').fill(`onboarding-${unique}@example.test`);
  await page.getByLabel('Password').fill('LocalFixture123!');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();

  await expect(page.getByText('Create your first workspace')).toBeVisible();
  await page.getByRole('button', { name: 'New workspace', exact: true }).click();
  await page.getByLabel('Workspace name').fill(`Onboarding ${unique}`);
  await page.getByRole('button', { name: 'Create workspace', exact: true }).click();

  await expect(page.getByText('No projects in this workspace')).toBeVisible();
  await page.getByRole('button', { name: 'Create project', exact: true }).click();
  await page.getByLabel('Project name').fill('Onboarding Project');
  await page.getByLabel('Issue key').fill('TEST');
  await page.getByRole('dialog').getByRole('button', { name: 'Create project', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Onboarding Project' })).toBeVisible();

  const todo = page.locator('section[aria-label="To Do"]');
  await todo.getByRole('button', { name: /add task/i }).click();
  await todo.getByPlaceholder('Task title...').fill('Local onboarding task');
  await todo.getByRole('button', { name: 'Add task', exact: true }).click();
  await expect(page.getByText('Local onboarding task', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Analytics', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Project analytics' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Project analytics' })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Board', exact: true }).click();
  await expect(page.getByText('Local onboarding task', { exact: true })).toBeVisible();
});
