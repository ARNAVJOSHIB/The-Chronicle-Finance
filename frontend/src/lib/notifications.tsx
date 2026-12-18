/**
 * Toast Notification System
 * 
 * Provides a lightweight, accessible toast notification system for user-facing updates.
 * Integrates with React context for global state management.
 */

'use client';

import { createContext, useContext, useReducer, useCallback, useState, ReactNode, useEffect, Dispatch as DispatchType } from 'react';
import type { ReactElement } from 'react';

// ── Types ──────────────────────────────────────────────────────────────────────────

export type ToastType = 'success' | 'error' | 'warning' | 'info' | 'loading';

export interface Toast {
  id: string;
  type: ToastType;
  title: string;
  message?: string;
  duration?: number; // ms, 0 = persistent
  action?: {
    label: string;
    onClick: () => void;
  };
  dismissible?: boolean;
  createdAt: number;
}

export interface ToastState {
  toasts: Toast[];
}

type ToastAction =
  | { type: 'ADD'; payload: Toast }
  | { type: 'REMOVE'; payload: string }
  | { type: 'CLEAR_ALL' }
  | { type: 'UPDATE'; payload: { id: string; updates: Partial<Toast> } };

// ── Reducer ────────────────────────────────────────────────────────────────────────

function toastReducer(state: ToastState, action: ToastAction): ToastState {
  switch (action.type) {
    case 'ADD':
      return { ...state, toasts: [...state.toasts, action.payload] };
    case 'REMOVE':
      return { ...state, toasts: state.toasts.filter(t => t.id !== action.payload) };
    case 'CLEAR_ALL':
      return { ...state, toasts: [] };
    case 'UPDATE':
      return {
        ...state,
        toasts: state.toasts.map(t => 
          t.id === action.payload.id ? { ...t, ...action.payload.updates } : t
        )
      };
    default:
      return state;
  }
}

// ── Context ────────────────────────────────────────────────────────────────────────

const ToastContext = createContext<{
  state: ToastState;
  dispatch: DispatchType<ToastAction>;
  addToast: (toast: Omit<Toast, 'id' | 'createdAt'>) => string;
  removeToast: (id: string) => void;
  clearAll: () => void;
} | null>(null);

// ── Provider ───────────────────────────────────────────────────────────────────────

export function ToastProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(toastReducer, { toasts: [] });

  const addToast = useCallback((toast: Omit<Toast, 'id' | 'createdAt'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const newToast: Toast = {
      ...toast,
      id,
      createdAt: Date.now(),
      dismissible: toast.dismissible ?? true,
      duration: toast.duration ?? (toast.type === 'loading' ? 0 : 5000)
    };
    dispatch({ type: 'ADD', payload: newToast });
    return id;
  }, []);

  const removeToast = useCallback((id: string) => {
    dispatch({ type: 'REMOVE', payload: id });
  }, []);

  const clearAll = useCallback(() => {
    dispatch({ type: 'CLEAR_ALL' });
  }, []);

  return (
    <ToastContext.Provider value={{ state, dispatch, addToast, removeToast, clearAll }}>
      {children}
      <ToastContainer toasts={state.toasts} onRemove={removeToast} />
    </ToastContext.Provider>
  );
}

// ── Hook ───────────────────────────────────────────────────────────────────────────

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}

// ── Toast Container (renders at portal root) ───────────────────────────────────────

function ToastContainer({ 
  toasts, 
  onRemove 
}: { 
  toasts: Toast[]; 
  onRemove: (id: string) => void 
}) {
  if (toasts.length === 0) return null;

  return (
    <div 
      className="fixed bottom-4 right-4 z-[9999] flex flex-col gap-2 pointer-events-none"
      role="region"
      aria-label="Notifications"
      aria-live="polite"
    >
      {toasts.map(toast => (
        <ToastElement key={toast.id} toast={toast} onRemove={onRemove} />
      ))}
    </div>
  );
}

// ── Individual Toast Element ───────────────────────────────────────────────────────

function ToastElement({ 
  toast, 
  onRemove 
}: { 
  toast: Toast; 
  onRemove: (id: string) => void 
}) {
  const [isExiting, setIsExiting] = useState(false);
  const [progress, setProgress] = useState(1);

  useEffect(() => {
    if (toast.duration && toast.duration > 0) {
      const start = Date.now();
      const interval = setInterval(() => {
        const elapsed = Date.now() - start;
        setProgress(1 - elapsed / toast.duration!);
        if (elapsed >= toast.duration!) {
          clearInterval(interval);
          setIsExiting(true);
          setTimeout(() => onRemove(toast.id), 200);
        }
      }, 50);
      return () => clearInterval(interval);
    }
  }, [toast.duration, toast.id, onRemove]);

  const typeStyles: Record<ToastType, string> = {
    success: 'border-l-4 border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20',
    error: 'border-l-4 border-red-500 bg-red-50 dark:bg-red-900/20',
    warning: 'border-l-4 border-amber-500 bg-amber-50 dark:bg-amber-900/20',
    info: 'border-l-4 border-blue-500 bg-blue-50 dark:bg-blue-900/20',
    loading: 'border-l-4 border-slate-500 bg-slate-50 dark:bg-slate-900/20 animate-pulse'
  };

  const iconMap: Record<ToastType, ReactElement> = {
    success: <svg className="w-5 h-5 text-emerald-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>,
    error: <svg className="w-5 h-5 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>,
    warning: <svg className="w-5 h-5 text-amber-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>,
    info: <svg className="w-5 h-5 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>,
    loading: <svg className="w-5 h-5 text-slate-500 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" /></svg>
  };

  return (
    <div
      className={`
        pointer-events-auto flex items-start gap-3 p-4 rounded-lg shadow-lg min-w-[300px] max-w-md
        transform transition-all duration-200 ease-out
        ${isExiting ? 'opacity-0 translate-x-full scale-95' : 'opacity-100 translate-x-0 scale-100'}
        ${typeStyles[toast.type]}
      `}
      role="alert"
      aria-live={toast.type === 'error' ? 'assertive' : 'polite'}
    >
      <div className="flex-shrink-0 mt-0.5">{iconMap[toast.type]}</div>
      
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-ink">{toast.title}</p>
        {toast.message && (
          <p className="text-sm text-ink-soft mt-1">{toast.message}</p>
        )}
        {toast.action && (
          <button
            onClick={toast.action.onClick}
            className="mt-2 text-sm font-medium text-primary hover:underline"
          >
            {toast.action.label}
          </button>
        )}
      </div>

      {toast.dismissible && (
        <button
          onClick={() => onRemove(toast.id)}
          className="flex-shrink-0 text-ink-soft hover:text-ink transition-colors"
          aria-label="Dismiss notification"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      )}

      {toast.duration && toast.duration > 0 && (
        <div 
          className="absolute bottom-0 left-0 h-1 bg-current/20 transition-all duration-75 ease-linear"
          style={{ width: `${progress * 100}%`, transformOrigin: 'left' }}
        />
      )}
    </div>
  );
}

// ── Convenience Functions ──────────────────────────────────────────────────────────

export function createNotificationHelpers() {
  let addToastFn: ReturnType<typeof useToast>['addToast'];
  let removeToastFn: ReturnType<typeof useToast>['removeToast'];
  let clearAllFn: ReturnType<typeof useToast>['clearAll'];

  const setFunctions = (fns: { 
    addToast: typeof addToastFn; 
    removeToast: typeof removeToastFn; 
    clearAll: typeof clearAllFn;
  }) => {
    addToastFn = fns.addToast;
    removeToastFn = fns.removeToast;
    clearAllFn = fns.clearAll;
  };

  return {
    setFunctions,
    toast: {
      success: (title: string, message?: string, options?: Partial<Toast>) => 
        addToastFn?.({ type: 'success', title, message, ...options }),
      error: (title: string, message?: string, options?: Partial<Toast>) => 
        addToastFn?.({ type: 'error', title, message, ...options }),
      warning: (title: string, message?: string, options?: Partial<Toast>) => 
        addToastFn?.({ type: 'warning', title, message, ...options }),
      info: (title: string, message?: string, options?: Partial<Toast>) => 
        addToastFn?.({ type: 'info', title, message, ...options }),
      loading: (title: string, message?: string, options?: Partial<Toast>) => 
        addToastFn?.({ type: 'loading', title, message, duration: 0, ...options }),
      remove: (id: string) => removeToastFn?.(id),
      clearAll: () => clearAllFn?.()
    }
  };
}

// Global notification helpers for non-React contexts
export const notifications = createNotificationHelpers();

// ── Simulation-specific notification helpers ───────────────────────────────────────

export const simulationNotifications = {
  // Called when a simulation completes successfully
  simulationComplete: (modelType: string, simulationId?: string) => 
    notifications.toast.success(
      'Simulation Complete',
      `${modelType} simulation finished successfully${simulationId ? ` (ID: ${simulationId})` : ''}`,
      { duration: 6000 }
    ),

  // Called when a simulation fails
  simulationError: (modelType: string, error: string) => 
    notifications.toast.error(
      'Simulation Failed',
      `${modelType}: ${error}`,
      { duration: 8000 }
    ),

  // Called when simulation starts
  simulationStarted: (modelType: string) => 
    notifications.toast.loading(
      'Running Simulation',
      `${modelType} simulation in progress...`,
      { duration: 0 }
    ),

  // Called when insights are generated
  insightsGenerated: (count: number) => 
    notifications.toast.info(
      'Insights Generated',
      `${count} deterministic insights computed from your results.`,
      { duration: 5000 }
    ),

  // Called when data is saved
  dataSaved: (type: 'simulation' | 'notes' | 'settings') => 
    notifications.toast.success(
      'Saved',
      `${type.charAt(0).toUpperCase() + type.slice(1)} saved successfully.`,
      { duration: 3000 }
    ),

  // Called when data save fails
  dataSaveError: (type: string, error: string) => 
    notifications.toast.error(
      'Save Failed',
      `Failed to save ${type}: ${error}`,
      { duration: 6000 }
    ),

  // Called when model validation produces warnings
  validationWarnings: (warnings: string[]) => 
    notifications.toast.warning(
      'Validation Warnings',
      warnings.join('; '),
      { duration: 8000 }
    ),

  // Called when a new model version is available
  modelUpdate: (modelName: string, version: string) => 
    notifications.toast.info(
      'Model Updated',
      `${modelName} updated to v${version}. Results may differ from previous runs.`,
      { 
        duration: 10000,
        action: { label: 'View Changes', onClick: () => {} }
      }
    ),

  // Called when data source updates
  dataRefreshed: (source: string) => 
    notifications.toast.success(
      'Data Refreshed',
      `${source} data has been updated.`,
      { duration: 4000 }
    ),

  // Called for export completion
  exportComplete: (format: string) => 
    notifications.toast.success(
      'Export Complete',
      `Results exported as ${format}.`,
      { duration: 4000 }
    ),

  // Called when comparison/baseline is available
  baselineComparison: (modelType: string) => 
    notifications.toast.info(
      'Baseline Comparison Ready',
      `Comparison with baseline available for ${modelType}.`,
      { duration: 5000 }
    )
};