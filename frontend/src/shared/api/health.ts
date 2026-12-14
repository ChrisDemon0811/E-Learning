import { getJson } from './client'

export interface Health {
  status: 'ok'
  service: 'e-learning-backend'
  version: string
}
export interface Readiness {
  status: 'ready'
  checks: { supabase: 'ok' }
}
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
export const isHealth = (v: unknown): v is Health =>
  isObject(v) &&
  v.status === 'ok' &&
  v.service === 'e-learning-backend' &&
  typeof v.version === 'string'
export const isReadiness = (v: unknown): v is Readiness =>
  isObject(v) && v.status === 'ready' && isObject(v.checks) && v.checks.supabase === 'ok'
export const getHealth = (signal?: AbortSignal) => getJson('/health', isHealth, signal)
export const getReadiness = (signal?: AbortSignal) => getJson('/health/ready', isReadiness, signal)
