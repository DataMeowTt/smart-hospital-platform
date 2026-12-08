// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { expect, test } from '@playwright/test';

const portals = [
  { name: 'Admin', url: process.env.E2E_ADMIN_URL ?? 'http://localhost:3000' },
  { name: 'Patient', url: process.env.E2E_PATIENT_URL ?? 'http://localhost:3001' },
  { name: 'Doctor', url: process.env.E2E_DOCTOR_URL ?? 'http://localhost:3002' },
];

for (const { name, url } of portals) {
  test(`${name} renders the sign-in form`, async ({ page }) => {
    const signInUrl = new URL('/signin', url);
    const response = await page.goto(signInUrl.href);
    expect(response?.ok(), `${name} sign-in must return a successful response`).toBe(true);
    await expect(page).toHaveURL(signInUrl.href);

    const email = page.getByTestId('auth.email');
    const emailSubmit = page.locator('form').filter({ has: email }).locator('button[type="submit"]');
    await expect(email).toBeVisible();
    await expect(emailSubmit).toBeVisible();

    // The first step checks the email domain's auth method without signing in.
    await email.fill('signin-probe@example.test');
    await emailSubmit.click();

    const password = page.getByTestId('auth.password');
    const passwordSubmit = page.locator('form').filter({ has: password }).locator('button[type="submit"]');
    await expect(password).toBeVisible();
    await expect(passwordSubmit).toBeVisible();
  });
}
