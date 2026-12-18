/**
 * Simulation Web Worker
 * Runs long-running financial simulations in a background thread
 * 
 * Messages:
 * - { id, type, payload } - Job request
 * 
 * Responses:
 * - { id, status, progress, result/error } - Job result
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

import { runModel } from '@/features/simulation/engine'

interface WorkerMessage {
  id: string
  type: string
  payload: any
}

interface WorkerResult {
  id: string
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled'
  progress: number
  result?: any
  error?: string
}

// Track running jobs
const runningJobs = new Map<string, boolean>()

// Handle messages from main thread
self.addEventListener('message', async (event: MessageEvent<WorkerMessage>) => {
  const message = event.data
  const result: WorkerResult = {
    id: message.id,
    status: 'running',
    progress: 0
  }
  
  runningJobs.set(message.id, true)
  
  try {
    // Simulate progress updates for long-running jobs
    if (message.type === 'monte-carlo' || message.type === 'portfolio-optimization') {
      // These take longer - send progress updates
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const numSteps = message.payload.numSimulations || 10000
      const progressInterval = setInterval(() => {
        if (!runningJobs.get(message.id)) {
          clearInterval(progressInterval)
          return
        }
        result.progress = Math.min(80, (result.progress + 5) % 85)
         
        ;(self as any).postMessage(result)
      }, 100)
    }
    
    // Run the simulation
    const startTime = performance.now()
    const simulationResult = await runModel(message.type as import('@/features/simulation/types').ModelType, message.payload)
    const endTime = performance.now()
    
    result.status = 'completed'
    result.progress = 100
    result.result = {
      ...simulationResult,
      executionTimeMs: Math.round(endTime - startTime)
    }
    
     
    ;(self as any).postMessage(result)
  } catch (error) {
    result.status = 'failed'
    result.error = error instanceof Error ? error.message : String(error)
     
    ;(self as any).postMessage(result)
  } finally {
    runningJobs.delete(message.id)
  }
})

// Handle cancellation
let cancelRequested = false

self.addEventListener('message', (event: MessageEvent) => {
  if (event.data?.type === 'cancel') {
    cancelRequested = true
  }
})