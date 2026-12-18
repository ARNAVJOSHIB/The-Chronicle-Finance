/**
 * Playwright E2E Tests - Simulation Execution
 * Tests running financial model simulations
 */

import { test, expect } from '@playwright/test'

test.describe('Simulation Execution', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
  })

  test('loads model page', async ({ page }) => {
    await page.click('text=Compound Interest')
    await expect(page).toHaveURL(/compound-interest/)
  })

  test('displays input parameters', async ({ page }) => {
    await page.goto('/compound-interest')
    
    await expect(page.locator('[name="principal"]')).toBeVisible()
    await expect(page.locator('[name="annualRate"]')).toBeVisible()
    await expect(page.locator('[name="years"]')).toBeVisible()
  })

  test('can execute compound interest simulation', async ({ page }) => {
    await page.goto('/compound-interest')
    
    // Fill in parameters
    await page.fill('[name="principal"]', '10000')
    await page.fill('[name="annualRate"]', '5')
    await page.fill('[name="years"]', '10')
    
    // Execute simulation
    await page.click('text=Execute Simulation')
    
    // Wait for results
    await expect(page.locator('text=Final Amount')).toBeVisible()
    await expect(page.locator('text=16470')).toBeVisible()
  })

  test('shows simulation results with metrics', async ({ page }) => {
    await page.goto('/compound-interest')
    
    await page.fill('[name="principal"]', '5000')
    await page.fill('[name="annualRate"]', '7')
    await page.fill('[name="years"]', '5')
    
    await page.click('text=Execute Simulation')
    
    // Check for summary metrics
    await expect(page.locator('text=Net Present Value')).toBeVisible()
    await expect(page.locator('text=Interest Earned')).toBeVisible()
  })
})