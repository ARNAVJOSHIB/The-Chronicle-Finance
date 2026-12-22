/**
 * Simulation API Service
 * Provides a wrapper around Supabase for simulation CRUD operations
 * Maintains the same API contract as the original localStorage simulationStore
 */

import type { SavedSimulation, ModelType, CompoundInterestData, DCFData, MonteCarloData, GBMData, PortfolioOptData, VaRData, CorrelationData, VolatilityData } from '../../features/simulation/types'

type SimulationParameters = CompoundInterestData | DCFData | MonteCarloData | GBMData | PortfolioOptData | VaRData | CorrelationData | VolatilityData;
type SimulationResults = Record<string, unknown>;
import { createClient } from './client'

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
  // Fallback for server-side or older environments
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

  getSimulations(): SavedSimulation[] {
    if (!isBrowser()) return []
    const data = window.localStorage.getItem(this.STORAGE_KEY)
    return data ? JSON.parse(data) : []
  },

  saveSimulations(sims: SavedSimulation[]) {
    if (isBrowser()) {
      window.localStorage.setItem(this.STORAGE_KEY, JSON.stringify(sims))
    }
  },

  getNextId(): number {
    if (!isBrowser()) return 1
    const counter = window.localStorage.getItem(this.COUNTER_KEY)
    const nextId = counter ? parseInt(counter, 10) + 1 : 1
    window.localStorage.setItem(this.COUNTER_KEY, nextId.toString())
    return nextId
  },

  async saveSimulation(data: {
    model_type: ModelType
    parameters: SimulationParameters
    results: SimulationResults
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
    this.saveSimulations(sims)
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
    this.saveSimulations(sims)
  },

  async deleteSimulation(id: string | number): Promise<void> {
    const sims = this.getSimulations()
    const filtered = sims.filter(s => s.id !== id)
    this.saveSimulations(filtered)
  }
}

/**
 * Convert database record to SavedSimulation type
 */
function mapToSimulation(record: Record<string, unknown>): SavedSimulation {
  return {
    id: record.id as string | number,
    user_id: record.user_id as string | null | undefined,
    model_type: record.model_type as ModelType,
    parameters: record.parameters as SavedSimulation['parameters'],
    results: record.results as SavedSimulation['results'],
    notes: record.notes as string | null | undefined,
    created_at: record.created_at as string
  }
}

/**
 * Map from SavedSimulation to database insert format
 */
function mapFromSimulation(data: {
  model_type: ModelType
  parameters: SimulationParameters
  results: Record<string, unknown>
  user_id?: string | null
  notes?: string | null
  model_version?: string
  model_engine_version?: string
  random_seed?: number
  dataset_version_id?: string
  execution_time_ms?: number
}): Record<string, unknown> {
  const result: Record<string, unknown> = {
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
 * Get current user from Supabase (inline implementation to avoid circular imports)
 */
async function getCurrentUser(): Promise<{ id: string; email: string } | null> {
  try {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    
    if (user) {
      return {
        id: user.id,
        email: user.email || ''
      }
    }
    return null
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
    parameters: SimulationParameters
    results: SimulationResults
    user_id?: string | null
    notes?: string | null
  }): Promise<SavedSimulation> {
    // Try Supabase first
    try {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      const userId = user?.id || data.user_id || null
      
      if (userId) {
        const { data: saved, error } = await supabase
          .from(TABLE_NAME)
          .insert(mapFromSimulation(data))
          .select('*')
          .single()

        if (error) {
          throw new Error(`Supabase error: ${error.message}`)
        }

        return mapToSimulation(saved)
      }
      throw new Error('No authenticated user')
    } catch (supabaseError: any) {
      // Fall back to localStorage if Supabase is unavailable or user not authenticated
      console.warn('Supabase not available, using localStorage:', supabaseError.message)
      return localStorageStore.saveSimulation(data)
    }
  },

  /**
   * Get a simulation by its ID
   * @param id - The simulation ID (UUID or number)
   * @returns The simulation data
   * @throws Error if simulation not found
   */
  async getSimulation(id: string | number): Promise<SavedSimulation> {
    try {
      const supabase = createClient()
      
      const { data, error } = await supabase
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
    } catch (supabaseError: any) {
      // Try localStorage as fallback for numeric IDs
      return localStorageStore.getSimulation(id)
    }
  },

  /**
   * Get all simulations for a user
   * @param userId - Optional user ID (defaults to current user)
   * @returns Array of simulations sorted by creation date (newest first)
   */
  async getUserSimulations(userId?: string): Promise<SavedSimulation[]> {
    try {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      const targetUserId = userId || user?.id
      
      if (!targetUserId) {
        throw new Error('User must be authenticated to fetch simulations')
      }

      const { data, error } = await supabase
        .from(TABLE_NAME)
        .select('*')
        .eq('user_id', targetUserId)
        .order('created_at', { ascending: false })

      if (error) {
        throw new Error(`Supabase error: ${error.message}`)
      }

      return data.map(mapToSimulation)
    } catch (supabaseError: any) {
      if (supabaseError.message.includes('authenticated')) {
        return localStorageStore.getUserSimulations(userId)
      }
      console.warn('Supabase error, using localStorage:', supabaseError.message)
      return localStorageStore.getUserSimulations(userId)
    }
  },

  /**
   * Get all simulations, optionally filtered by model type
   * @param modelType - Optional model type filter
   * @returns Array of simulations sorted by creation date (newest first)
   */
  async getAllSimulations(modelType?: ModelType): Promise<SavedSimulation[]> {
    try {
      const supabase = createClient()
      
      let query = supabase.from(TABLE_NAME).select('*').order('created_at', { ascending: false })
      
      if (modelType) {
        query = query.eq('model_type', modelType)
      }

      const { data, error } = await query

      if (error) {
        throw new Error(`Supabase error: ${error.message}`)
      }

      return data.map(mapToSimulation)
    } catch (supabaseError: any) {
      console.warn('Supabase error, using localStorage:', supabaseError.message)
      return localStorageStore.getAllSimulations(modelType)
    }
  },

  /**
   * Save notes on a simulation
   * @param simulationId - The simulation ID
   * @param notes - The notes content
   */
  async saveNotes(simulationId: string | number, notes: string): Promise<void> {
    try {
      const supabase = createClient()
      
      const { error } = await supabase
        .from(TABLE_NAME)
        .update({ notes })
        .eq('id', simulationId)

      if (error) {
        throw new Error(`Supabase error: ${error.message}`)
      }
    } catch (supabaseError: any) {
      console.warn('Supabase error, using localStorage:', supabaseError.message)
      return localStorageStore.saveNotes(simulationId, notes)
    }
  },

  /**
   * Delete a simulation
   * @param id - The simulation ID
   */
  async deleteSimulation(id: string | number): Promise<void> {
    try {
      const supabase = createClient()
      
      const { error } = await supabase
        .from(TABLE_NAME)
        .delete()
        .eq('id', id)

      if (error) {
        throw new Error(`Supabase error: ${error.message}`)
      }
    } catch (supabaseError: any) {
      console.warn('Supabase error, using localStorage:', supabaseError.message)
      return localStorageStore.deleteSimulation(id)
    }
  },

  /**
   * Run simulation with version tracking
   * Saves as a simulation run (versioned) and returns the result
   * @param data - Simulation parameters and results
   * @returns The saved simulation run
   */
  async saveSimulationRun(data: {
    model_type: ModelType
    parameters: any
    results: any
    model_version: string
    model_engine_version: string
    random_seed?: number
    dataset_version_id?: string
    execution_time_ms?: number
  }): Promise<SavedSimulation> {
    try {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      const userId = user?.id
      
      if (!userId) {
        throw new Error('User must be authenticated to save simulation runs')
      }

      const { data: saved, error } = await supabase
        .from(TABLE_NAME)
        .insert({
          ...mapFromSimulation(data),
          user_id: userId
        })
        .select('*')
        .single()

      if (error) {
        throw new Error(`Supabase error: ${error.message}`)
      }

      return mapToSimulation(saved)
    } catch (supabaseError: any) {
      console.warn('Supabase error, using localStorage:', supabaseError.message)
      // For simulation runs, we'll use a hybrid approach - save to local storage when not authenticated
      const user = await getCurrentUser()
      if (!user) {
        // Fall back completely to localStorage
        return localStorageStore.saveSimulation({
          ...data,
          user_id: null
        } as any)
      }
      throw supabaseError
    }
  },

  /**
   * Get current authenticated user
   */
  async getCurrentUser(): Promise<{ id: string; email: string } | null> {
    return getCurrentUser()
  }
}

// Export type for external use
export type { SavedSimulation }