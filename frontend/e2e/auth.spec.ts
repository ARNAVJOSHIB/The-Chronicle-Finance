/**
 * Playwright E2E Tests - Authentication Flow
 * Tests sign in, sign up, and session management
 */

import { test, expect } from '@playwright/test'

test.describe('Authentication Flow', () => {
  test.beforeEach(async ({ page }) => {
    // Clear any existing auth state
    await page.context().clearCookies()
    await page.goto('/')
  })

  test('shows sign in button for unauthenticated users', async ({ page }) => {
    // Should show sign in option
    await expect(page.locator('text=Sign in')).toBeVisible()
  })

  test('navigates to auth page', async ({ page }) => {
    await page.click('text=Sign in')
    await expect(page).toHaveURL(/\/auth/)
  })

  test('can navigate from auth page', async ({ page }) => {
    await page.goto('/auth')
    await expect(page.locator('text=Sign in')).toBeVisible()
    await expect(page.locator('[type="email"]')).toBeVisible()
    await expect(page.locator('[type="password"]')).toBeVisible()
  })
})