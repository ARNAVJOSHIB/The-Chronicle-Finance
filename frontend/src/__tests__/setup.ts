/**
 * Vitest global setup — shared fixtures and environment bootstrapping.
 * Owned by backend-infra (infrastructure); test files are owned by qa-release.
 */

import { afterEach, beforeEach, vi } from 'vitest'

// Deterministic environment for all tests
beforeEach(() => {
  // Clean localStorage between tests (jsdom provides localStorage)
  window.localStorage.clear()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

// Suppress noisy console warnings from Supabase realtime in tests
const originalWarn = console.warn
console.warn = (...args: unknown[]) => {
  const msg = String(args[0] ?? '')
  if (msg.includes('realtime') || msg.includes('GoTrueClient')) return
  originalWarn(...args)
}
