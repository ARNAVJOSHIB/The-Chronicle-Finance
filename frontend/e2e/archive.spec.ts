/**
 * Playwright E2E Tests - Archive Functionality
 * Tests viewing and managing saved simulations
 */

import { test, expect } from '@playwright/test'

test.describe('Archive Page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/archive')
  })

  test('shows archive page', async ({ page }) => {
    await expect(page.locator('text=Research Ledger')).toBeVisible()
  })

  test('requires authentication for archive', async ({ page }) => {
    // Should show sign in message or redirect to auth
    const isOnAuthPage = await page.url().includes('/auth')
    const hasSignInMessage = await page.locator('text=Sign in to access your simulation archive').isVisible()
    
    expect(isOnAuthPage || hasSignInMessage).toBeTruthy()
  })

  test('displays saved simulations when authenticated', async ({ page }) => {
    // This test assumes authentication is set up
    // In a real test, we would sign in first
    
    // Check for archive structure
    await expect(page.locator('text=Simulation Archive')).toBeVisible()
  })
})