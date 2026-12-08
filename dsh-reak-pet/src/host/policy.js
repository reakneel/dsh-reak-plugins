/** Versioned local policy for the fat-fish super agent. */
import { key } from './util.js'

export const DEFAULT_POLICY = Object.freeze({
  version: 'v1',
  acceptMode: 'auto',
  paused: false,
  maxWorkers: 3,
  sources: {
    panel: { enabled: true, label: '肥鱼面板' },
    handoff: { enabled: true, label: '巡检移交' },
  },
})

const MODES = new Set(['off', 'observe', 'auto'])

export function normalizePolicy(value) {
  const input = value && typeof value === 'object' ? value : {}
  const sources = { ...DEFAULT_POLICY.sources }
  for (const [name, part] of Object.entries(input.sources ?? {})) {
    if (!part || typeof part !== 'object') continue
    sources[name] = {
      enabled: part.enabled !== false,
      label: typeof part.label === 'string' && part.label ? part.label : (DEFAULT_POLICY.sources[name]?.label ?? name),
    }
  }
  return {
    version: typeof input.version === 'string' && input.version ? input.version : DEFAULT_POLICY.version,
    acceptMode: MODES.has(input.acceptMode) ? input.acceptMode : DEFAULT_POLICY.acceptMode,
    paused: input.paused === true,
    maxWorkers: Number.isInteger(input.maxWorkers) && input.maxWorkers > 0 ? Math.min(input.maxWorkers, 16) : DEFAULT_POLICY.maxWorkers,
    sources,
  }
}

/** The version covers rules, accept mode and source parts, like a Mandate snapshot. */
export function policyVersion(policy) {
  return policy.version + ':' + key(JSON.stringify(policy))
}

export function sourceAllowed(policy, source) {
  return policy.sources[source]?.enabled === true
}
