/**
 * Monitoring, Error Tracking, and Rate Limiting Utilities
 * 
 * Provides:
 * - API error handling with retry logic
 * - Rate limiting for user actions
 * - Performance monitoring
 * - Error logging to Supabase audit_log
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

import { createClient } from './supabase/client'

export interface ApiError extends Error {
  status?: number
  code?: string
}

export interface RateLimitConfig {
  maxRequests: number
  windowMs: number
}

export interface ErrorLogEntry {
  message: string
  stack?: string
  url?: string
  userAgent?: string
  timestamp: Date
}

// Rate limiter storage
const rateLimitStore = new Map<string, number[]>()

/**
 * Create an API error with proper typing
 */
export function createApiError(message: string, status?: number, code?: string): ApiError {
  const error = new Error(message) as ApiError
  error.status = status
  error.code = code
  return error
}

/**
 * Check if request should be rate limited
 */
export function isRateLimited(key: string, config: RateLimitConfig): boolean {
  const now = Date.now()
  const requests = rateLimitStore.get(key) || []
  
  // Clean old requests
  const validRequests = requests.filter(time => now - time < config.windowMs)
  rateLimitStore.set(key, validRequests)
  
  return validRequests.length >= config.maxRequests
}

/**
 * Record a request for rate limiting
 */
export function recordRequest(key: string): void {
  const now = Date.now()
  const requests = rateLimitStore.get(key) || []
  requests.push(now)
  rateLimitStore.set(key, requests)
}

/**
 * Get remaining requests in current window
 */
export function getRemainingRequests(key: string, config: RateLimitConfig): number {
  const now = Date.now()
  const requests = rateLimitStore.get(key) || []
  const validRequests = requests.filter(time => now - time < config.windowMs)
  rateLimitStore.set(key, validRequests)
  
  return Math.max(0, config.maxRequests - validRequests.length)
}

/**
 * Default rate limit configs
 */
export const RateLimits = {
  API: { maxRequests: 100, windowMs: 60000 }, // 100 requests per minute
  SEARCH: { maxRequests: 30, windowMs: 60000 }, // 30 searches per minute
  SIMULATION: { maxRequests: 10, windowMs: 60000 }, // 10 simulations per minute
}

/**
 * Async wrapper with retry logic
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  retries: number = 3,
  delay: number = 1000
): Promise<T> {
  let lastError: Error | undefined
  
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn()
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error))
      
      if (i < retries) {
        // Exponential backoff
        await new Promise(resolve => setTimeout(resolve, delay * Math.pow(2, i)))
      }
    }
  }
  
  throw lastError
}

/**
 * Performance monitoring
 */
export class PerformanceMonitor {
  static start(label: string): string {
    if (typeof performance !== 'undefined') {
      performance.mark(`${label}-start`)
      return label
    }
    return ''
  }
  
  static end(label: string): number | null {
    if (typeof performance !== 'undefined') {
      performance.mark(`${label}-end`)
      const measure = performance.measure(label, `${label}-start`, `${label}-end`)
      performance.clearMarks(`${label}-start`)
      performance.clearMarks(`${label}-end`)
      return measure.duration
    }
    return null
  }
}

/**
 * Log error to audit log
 */
export async function logError(entry: ErrorLogEntry): Promise<void> {
  try {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    
    await supabase.from('audit_logs').insert({
      user_id: user?.id,
      action: 'error',
      resource_type: 'client',
      details: entry
    })
  } catch (e) {
    console.warn('Failed to log error to Supabase:', e)
  }
}

/**
 * Wrap async function with error handling and logging
 */
export function withErrorHandling<T extends (...args: any[]) => Promise<any>>(
  fn: T,
  context: string
): T {
  return (async (...args: Parameters<T>) => {
    try {
      return await fn(...args)
    } catch (error) {
      const entry: ErrorLogEntry = {
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        url: typeof window !== 'undefined' ? window.location.href : undefined,
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : undefined,
        timestamp: new Date()
      }
      
      console.error(`Error in ${context}:`, error)
      await logError(entry)
      
      throw error
    }
  }) as T
}

/**
 * Check for common error patterns and provide helpful messages
 */
export function analyzeError(error: Error): string {
  const message = error.message.toLowerCase()
  
  if (message.includes('supabase')) {
    return 'Database connection issue. Please check your network and try again.'
  }
  if (message.includes('unauthorized') || message.includes('401')) {
    return 'Authentication required. Please sign in again.'
  }
  if (message.includes('forbidden') || message.includes('403')) {
    return 'Access denied. You may not have permission to perform this action.'
  }
  if (message.includes('timeout')) {
    return 'Request timed out. Please try again.'
  }
  if (message.includes('network') || message.includes('fetch')) {
    return 'Network error. Please check your connection.'
  }
  
  return 'An unexpected error occurred. Please try again.'
}

/**
 * Global error handler setup
 */
export function setupGlobalErrorHandling(): void {
  if (typeof window === 'undefined') return
  
  window.addEventListener('error', (event) => {
    const entry: ErrorLogEntry = {
      message: event.message,
      stack: event.error?.stack,
      url: window.location.href,
      userAgent: navigator.userAgent,
      timestamp: new Date()
    }
    logError(entry)
  })
  
  window.addEventListener('unhandledrejection', (event) => {
    const error = event.reason instanceof Error 
      ? event.reason 
      : new Error(String(event.reason))
    
    const entry: ErrorLogEntry = {
      message: error.message,
      stack: error.stack,
      url: window.location.href,
      userAgent: navigator.userAgent,
      timestamp: new Date()
    }
    logError(entry)
  })
}

/**
 * Security audit: verify no service-role keys in client code
 */
export function checkForSecretKey(): boolean {
  const envVars = Object.keys(process.env)
  const hasSecretKey = envVars.some(key => 
    key.toUpperCase().includes('SERVICE_ROLE') || 
    key.toUpperCase().includes('SECRET')
  )
  
  if (hasSecretKey && typeof window !== 'undefined') {
    console.error('SECURITY: Service role key detected in client code!')
    return false
  }
  
  return true
}