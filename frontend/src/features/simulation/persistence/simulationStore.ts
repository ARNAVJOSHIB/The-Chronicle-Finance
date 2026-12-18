/**
 * Simulation Store - Persistence Layer
 * 
 * This module provides a unified persistence API for simulations that uses
 * Supabase as the primary backend with localStorage fallback for offline support
 * and backward compatibility.
 * 
 * API Contract (maintained for backward compatibility):
 * - saveSimulation(data): Promise<SavedSimulation>
 * - getSimulation(id): Promise<SavedSimulation>
 * - getUserSimulations(userId?): Promise<SavedSimulation[]>
 * - getAllSimulations(modelType?): Promise<SavedSimulation[]>
 * - saveNotes(simulationId, notes): Promise<void>
 */

import type { SavedSimulation, ModelType } from '../types'

const TABLE_NAME = 'simulations'

/**
 * Generate a secure random share token for public simulation links
 */
function generateShareToken(): string {
  if (typeof window !== 'undefined' && window.crypto && window.crypto.getRandomValues) {
    const array = new Uint8Array(16)
    window.crypto.getRandomValues(array)
    return Array.from(array, byte => byte.toString(16).padStart(2, '0')).join('')
  }
  return Math.random().toString(16).slice(2) + Math.random().toString(16).slice(2)
}

/**
 * Check if we're running in a browser environment
 */
function isBrowser(): boolean {
  return typeof window !== 'undefined'
}

/**
 * LocalStorage fallback implementation for when Supabase is not available
 */
const localStorageStore = {
  STORAGE_KEY: 'chronicle:simulations',
  COUNTER_KEY: 'chronicle:sim_counter',
  MAX_STORAGE_BYTES: 5 * 1024 * 1024, // 5MB limit
  
  getSimulations(): SavedSimulation[] {
    if (!isBrowser()) return []
    try {
      const data = window.localStorage.getItem(this.STORAGE_KEY)
      return data ? JSON.parse(data) : []
    } catch (e) {
      console.warn('Failed to read simulations from localStorage:', e)
      return []
    }
  },
  
  getStorageUsage(): number {
    if (!isBrowser()) return 0
    try {
      const data = window.localStorage.getItem(this.STORAGE_KEY)
      return new Blob([data || '']).size
    } catch {
      return 0
    }
  },
  
  pruneOldest(count: number = 5): SavedSimulation[] {
    const sims = this.getSimulations()
    const sorted = sims.sort((a, b) => 
      new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    )
    return sorted.slice(count)
  },
  
  saveSimulations(sims: SavedSimulation[]): boolean {
    if (!isBrowser()) return true
    
    try {
      const serialized = JSON.stringify(sims)
      const estimatedSize = new Blob([serialized]).size
      
      // Check quota - prune oldest if needed
      if (estimatedSize > this.MAX_STORAGE_BYTES) {
        const pruned = this.pruneOldest(Math.max(5, Math.floor(sims.length / 2)))
        const prunedSerialized = JSON.stringify(pruned)
        const prunedSize = new Blob([prunedSerialized]).size
        
        if (prunedSize > this.MAX_STORAGE_BYTES) {
          console.warn('LocalStorage quota exceeded even after pruning')
          return false
        }
        
        window.localStorage.setItem(this.STORAGE_KEY, JSON.stringify(pruned))
        return true
      }
      
      window.localStorage.setItem(this.STORAGE_KEY, serialized)
      return true
    } catch (e: any) {
      if (e.name === 'QuotaExceededError') {
        console.warn('LocalStorage quota exceeded, attempting to prune...')
        
        // Try aggressive pruning - keep only recent simulations
        const sims = this.getSimulations()
        const pruned = sims.slice(-10) // Keep only last 10
        
        try {
          window.localStorage.setItem(this.STORAGE_KEY, JSON.stringify(pruned))
          console.log('Pruned simulations successfully')
          return true
        } catch {
          console.error('Failed to save even after aggressive pruning')
          throw new Error('LocalStorage quota exceeded - cannot save simulation data')
        }
      }
      throw e
    }
  },

  getNextId(): number {
    if (!isBrowser()) return 1
    try {
      const counter = window.localStorage.getItem(this.COUNTER_KEY)
      const nextId = counter ? parseInt(counter, 10) + 1 : 1
      window.localStorage.setItem(this.COUNTER_KEY, nextId.toString())
      return nextId
    } catch {
      return Date.now() // Fallback to timestamp-based ID
    }
  },

  async saveSimulation(data: {
    model_type: ModelType
    parameters: Record<string, unknown>
    results: Record<string, unknown>
    user_id?: string | null
    notes?: string | null
  }): Promise<SavedSimulation> {
    const sims = this.getSimulations()
    const newSim: SavedSimulation = {
      id: this.getNextId(),
      user_id: data.user_id || null,
      model_type: data.model_type,
      parameters: data.parameters,
      results: data.results,
      notes: data.notes || null,
      created_at: new Date().toISOString()
    }
    sims.push(newSim)
    
    const success = this.saveSimulations(sims)
    if (!success) {
      throw new Error('Unable to save simulation - localStorage quota exceeded')
    }
    
    return newSim
  },

  async getSimulation(id: string | number): Promise<SavedSimulation> {
    const sims = this.getSimulations()
    const sim = sims.find(s => s.id === id)
    if (!sim) throw new Error('Simulation not found')
    return sim
  },

  async getUserSimulations(userId?: string): Promise<SavedSimulation[]> {
    const sims = this.getSimulations()
    const filtered = userId 
      ? sims.filter(s => s.user_id === userId || !s.user_id)
      : sims.filter(s => !s.user_id)
    return filtered.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
  },

  async getAllSimulations(modelType?: ModelType): Promise<SavedSimulation[]> {
    const sims = this.getSimulations()
    const filtered = modelType ? sims.filter(s => s.model_type === modelType) : sims
    return filtered.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
  },

  async saveNotes(simulationId: string | number, notes: string): Promise<void> {
    const sims = this.getSimulations()
    const index = sims.findIndex(s => s.id === simulationId)
    if (index === -1) throw new Error('Simulation not found')
    sims[index].notes = notes
    const success = this.saveSimulations(sims)
    if (!success) {
      throw new Error('Unable to save notes - localStorage quota exceeded')
    }
  },

  async deleteSimulation(id: string | number): Promise<void> {
    const sims = this.getSimulations()
    const filtered = sims.filter(s => s.id !== id)
    this.saveSimulations(filtered)
  }
}

/** Domain types for database operations */
interface SimulationRecord {
  id?: string
  user_id?: string | null
  model_type: ModelType
  parameters: Record<string, unknown>
  results: Record<string, unknown>
  notes?: string | null
  model_version?: string
  model_engine_version?: string
  random_seed?: number
  dataset_version_id?: string
  execution_time_ms?: number
}

/**
 * Convert database record to SavedSimulation type
 */
function mapToSimulation(record: SimulationRecord): SavedSimulation {
  // Supabase uses string UUID, localStorage uses number
  // Both should be assignable to SavedSimulation.id (string | number)
  const id: string | number = record.id ?? 0
  return {
    id,
    user_id: record.user_id,
    model_type: record.model_type,
    parameters: record.parameters,
    results: record.results,
    notes: record.notes,
    created_at: new Date().toISOString()
  }
}

/**
 * Map from SavedSimulation to database insert format
 */
function mapFromSimulation(data: {
  model_type: ModelType
  parameters: Record<string, unknown>
  results: Record<string, unknown>
  user_id?: string | null
  notes?: string | null
  model_version?: string
  model_engine_version?: string
  random_seed?: number
  dataset_version_id?: string
  execution_time_ms?: number
}): SimulationRecord {
  const result: SimulationRecord = {
    model_type: data.model_type,
    parameters: data.parameters,
    results: data.results,
    user_id: data.user_id || null,
    notes: data.notes || null
  }
  
  if (data.model_version !== undefined) result.model_version = data.model_version
  if (data.model_engine_version !== undefined) result.model_engine_version = data.model_engine_version
  if (data.random_seed !== undefined) result.random_seed = data.random_seed
  if (data.dataset_version_id !== undefined) result.dataset_version_id = data.dataset_version_id
  if (data.execution_time_ms !== undefined) result.execution_time_ms = data.execution_time_ms
  
  return result
}

/**
 * Try to get a Supabase client and check if authenticated
 */
async function getSupabaseClient(): Promise<{ client: ReturnType<typeof import('@/lib/supabase/client').createClient>; user: unknown } | null> {
  try {
    const { createClient } = await import('@/lib/supabase/client')
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    return user ? { client: supabase, user } : null
  } catch {
    return null
  }
}

/**
 * SimulationStore - Provides async methods for simulation CRUD operations
 * Uses Supabase as the primary persistence layer with localStorage fallback
 * Maintains backward compatibility with the original API contract
 */
export const simulationStore = {
  /**
   * Save a new simulation to the database
   * @param data - Simulation data including model_type, parameters, results
   * @returns The saved simulation with ID and timestamp
   */
  async saveSimulation(data: {
    model_type: ModelType
    parameters: Record<string, unknown>
    results: Record<string, unknown>
    user_id?: string | null
    notes?: string | null
  }): Promise<SavedSimulation> {
    // Try Supabase first
    const supabaseInfo = await getSupabaseClient()
    
    if (supabaseInfo) {
      try {
        const { data: saved, error } = await supabaseInfo.client
          .from(TABLE_NAME)
          .insert(mapFromSimulation(data))
          .select('*')
          .single()

        if (error) {
          throw new Error(`Supabase error: ${error.message}`)
        }

        return mapToSimulation(saved)
      } catch (supabaseError: unknown) {
        const errorMessage = supabaseError instanceof Error ? supabaseError.message : String(supabaseError)
        console.warn('Supabase save failed, using localStorage:', errorMessage)
      }
    }
    
    // Fall back to localStorage if Supabase is unavailable or user not authenticated
    return localStorageStore.saveSimulation(data)
  },

  /**
   * Get a simulation by its ID
   * @param id - The simulation ID (UUID or number)
   * @returns The simulation data
   * @throws Error if simulation not found
   */
  async getSimulation(id: string | number): Promise<SavedSimulation> {
    // Try Supabase first for UUID-based IDs
    const supabaseInfo = await getSupabaseClient()
    
    if (supabaseInfo && typeof id === 'string') {
      try {
        const { data, error } = await supabaseInfo.client
          .from(TABLE_NAME)
          .select('*')
          .eq('id', id)
          .single()

        if (error) {
          if (error.code === 'PGRST116' || error.message.includes('not found')) {
            throw new Error('Simulation not found')
          }
          throw new Error(`Supabase error: ${error.message}`)
        }

        return mapToSimulation(data)
      } catch (supabaseError: unknown) {
        const errorMessage = supabaseError instanceof Error ? supabaseError.message : String(supabaseError)
        console.warn('Supabase get failed, using localStorage:', errorMessage)
      }
    }
    
    // Try localStorage (for numeric IDs or when Supabase fails)
    return localStorageStore.getSimulation(id)
  },

  /**
   * Get all simulations for a user
   * @param userId - Optional user ID (defaults to current user)
   * @returns Array of simulations sorted by creation date (newest first)
   */
  async getUserSimulations(userId?: string): Promise<SavedSimulation[]> {
    // Try Supabase first
    const supabaseInfo = await getSupabaseClient()
    
    if (supabaseInfo) {
      try {
        const targetUserId = userId || (supabaseInfo.user as { id: string }).id
        
        const { data, error } = await supabaseInfo.client
          .from(TABLE_NAME)
          .select('*')
          .eq('user_id', targetUserId)
          .order('created_at', { ascending: false })

        if (error) {
          throw new Error(`Supabase error: ${error.message}`)
        }

        return data.map(mapToSimulation)
      } catch (supabaseError: unknown) {
        const errorMessage = supabaseError instanceof Error ? supabaseError.message : String(supabaseError)
        console.warn('Supabase getUserSimulations failed, using localStorage:', errorMessage)
      }
    }
    
    return localStorageStore.getUserSimulations(userId)
  },

  /**
   * Get all simulations, optionally filtered by model type
   * @param modelType - Optional model type filter
   * @returns Array of simulations sorted by creation date (newest first)
   */
  async getAllSimulations(modelType?: ModelType): Promise<SavedSimulation[]> {
    const supabaseInfo = await getSupabaseClient()
    
    if (supabaseInfo) {
      try {
        let query = supabaseInfo.client.from(TABLE_NAME).select('*').order('created_at', { ascending: false })
        
        if (modelType) {
          query = query.eq('model_type', modelType)
        }

        const { data, error } = await query

        if (error) {
          throw new Error(`Supabase error: ${error.message}`)
        }

        return data.map(mapToSimulation)
      } catch (supabaseError: unknown) {
        const errorMessage = supabaseError instanceof Error ? supabaseError.message : String(supabaseError)
        console.warn('Supabase getAllSimulations failed, using localStorage:', errorMessage)
      }
    }
    
    return localStorageStore.getAllSimulations(modelType)
  },

  /**
   * Save notes on a simulation
   * @param simulationId - The simulation ID
   * @param notes - The notes content
   */
  async saveNotes(simulationId: string | number, notes: string): Promise<void> {
    const supabaseInfo = await getSupabaseClient()
    
    if (supabaseInfo && typeof simulationId === 'string') {
      try {
        const { error } = await supabaseInfo.client
          .from(TABLE_NAME)
          .update({ notes })
          .eq('id', simulationId)

        if (error) {
          throw new Error(`Supabase error: ${error.message}`)
        }
        return
      } catch (supabaseError: unknown) {
        const errorMessage = supabaseError instanceof Error ? supabaseError.message : String(supabaseError)
        console.warn('Supabase saveNotes failed, using localStorage:', errorMessage)
      }
    }
    
    return localStorageStore.saveNotes(simulationId, notes)
  },

  /**
   * Delete a simulation
   * @param id - The simulation ID
   */
  async deleteSimulation(id: string | number): Promise<void> {
    const supabaseInfo = await getSupabaseClient()
    
    if (supabaseInfo && typeof id === 'string') {
      try {
        const { error } = await supabaseInfo.client
          .from(TABLE_NAME)
          .delete()
          .eq('id', id)

        if (error) {
          throw new Error(`Supabase error: ${error.message}`)
        }
        return
      } catch (supabaseError: unknown) {
        const errorMessage = supabaseError instanceof Error ? supabaseError.message : String(supabaseError)
        console.warn('Supabase deleteSimulation failed, using localStorage:', errorMessage)
      }
    }
    
    return localStorageStore.deleteSimulation(id)
  }
}

// Export type for external use
export type { SavedSimulation }
