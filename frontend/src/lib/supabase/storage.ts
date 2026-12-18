/**
 * Storage Service for Supabase Storage
 * Handles bucket creation, file uploads/downloads, and access control
 * 
 * Buckets:
 * - reports: Generated PDF/HTML reports, public read access
 * - datasets: User-uploaded datasets, private by default
 * - exports: Simulation exports (CSV, JSON), shareable via tokens
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

import { createClient } from './client'

// Bucket names
export const BUCKETS = {
  REPORTS: 'reports',
  DATASETS: 'datasets',
  EXPORTS: 'exports'
} as const

// Access levels
export type AccessLevel = 'public' | 'private' | 'shareable'

/**
 * Initialize storage buckets with proper configuration
 * Run this once when setting up the project
 */
export async function initializeStorage(): Promise<void> {
  const supabase = createClient()
  
  // Bucket configurations (avif and imageSize options not supported in all Supabase versions):
  const buckets = [
    { name: BUCKETS.REPORTS, public: true },
    { name: BUCKETS.DATASETS, public: false },
    { name: BUCKETS.EXPORTS, public: false }
  ]

  for (const bucket of buckets) {
    const { error } = await supabase.storage.createBucket(bucket.name, {
      public: bucket.public
    })
    
    if (error && error.message !== 'Bucket already exists') {
      console.error(`Error creating bucket ${bucket.name}:`, error)
    }
  }
}

/**
 * Upload a file to storage
 */
export async function uploadFile(
  bucket: typeof BUCKETS[keyof typeof BUCKETS],
  path: string,
  file: File | Blob,
  options?: {
    access?: AccessLevel
    cacheControl?: string
    upsert?: boolean
  }
): Promise<{ data: any; error: any }> {
  const supabase = createClient()
  
  const uploadOptions = {
    cacheControl: options?.cacheControl || '3600',
    upsert: options?.upsert || false
  }

  const { data, error } = await supabase.storage
    .from(bucket)
    .upload(path, file, uploadOptions)
  
  return { data, error }
}

/**
 * Download a file from storage
 */
export async function downloadFile(
  bucket: typeof BUCKETS[keyof typeof BUCKETS],
  path: string
): Promise<{ data: any; error: any }> {
  const supabase = createClient()
  
  const { data, error } = await supabase.storage
    .from(bucket)
    .download(path)
  
  return { data, error }
}

/**
 * Get a public URL for a file
 */
export async function getPublicUrl(
  bucket: typeof BUCKETS[keyof typeof BUCKETS],
  path: string
): Promise<string> {
  const supabase = createClient()
  
  const { data } = supabase.storage
    .from(bucket)
    .getPublicUrl(path)
  
  return data?.publicUrl || ''
}

/**
 * Generate a signed URL for private files
 */
export async function getSignedUrl(
  bucket: typeof BUCKETS[keyof typeof BUCKETS],
  path: string,
  expiresIn: number = 3600
): Promise<{ signedUrl: string; error: any }> {
  const supabase = createClient()
  
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(path, expiresIn)
  
  return { signedUrl: data?.signedUrl || '', error }
}

/**
 * Delete a file from storage
 */
export async function deleteFile(
  bucket: typeof BUCKETS[keyof typeof BUCKETS],
  paths: string[]
): Promise<{ data: any; error: any }> {
  const supabase = createClient()
  
  const { data, error } = await supabase.storage
    .from(bucket)
    .remove(paths)
  
  return { data, error }
}

/**
 * List files in a bucket/path
 */
export async function listFiles(
  bucket: typeof BUCKETS[keyof typeof BUCKETS],
  prefix?: string
): Promise<{ data: any; error: any }> {
  const supabase = createClient()
  
  const { data, error } = await supabase.storage
    .from(bucket)
    .list(prefix || '')
  
  return { data, error }
}

/**
 * Move a file within storage
 */
export async function moveFile(
  bucket: typeof BUCKETS[keyof typeof BUCKETS],
  fromPath: string,
  toPath: string
): Promise<{ data: any; error: any }> {
  const supabase = createClient()
  
  const { data, error } = await supabase.storage
    .from(bucket)
    .move(fromPath, toPath)
  
  return { data, error }
}

/**
 * Copy a file within storage
 */
export async function copyFile(
  bucket: typeof BUCKETS[keyof typeof BUCKETS],
  fromPath: string,
  toPath: string
): Promise<{ data: any; error: any }> {
  const supabase = createClient()
  
  const { data, error } = await supabase.storage
    .from(bucket)
    .copy(fromPath, toPath)
  
  return { data, error }
}