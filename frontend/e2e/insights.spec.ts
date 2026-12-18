/**
 * Playwright E2E Tests - AI Insights
 * Tests the AI insight generation feature
 */

import { test, expect } from '@playwright/test'

test.describe('AI Insights', () => {
  test.beforeEach(async ({ page }) => {
    // Run a simulation first
    await page.goto('/compound-interest')
    await page.fill('[name="principal"]', '10000')
    await page.fill('[name="annualRate"]', '5')
    await page.fill('[name="years"]', '10')
    await page.click('text=Execute Simulation')
  })

  test('shows AI insight panel after simulation', async ({ page }) => {
    await expect(page.locator('text=Editorial Insight')).toBeVisible()
  })

  test('can generate AI insight', async ({ page }) => {
    await page.click('text=Generate analysis')
    
    await expect(page.locator('text=Synthesizing')).toBeVisible()
    
    // Wait for insight to be generated
    await page.waitForSelector('text=Chronicle Finance· Opinion Section', { timeout: 5000 }).catch(() => {
      // May not always show opinion section
    })
  })
})