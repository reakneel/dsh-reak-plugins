/** Host half of the fat-fish super agent bundle. */
import { Runtime } from './runtime.js'

/** `config.stateDir` from cordis.patch.yml selects the SQLite/work directory; empty means the DSH_HOME default. */
export const name = 'fat-fish-pet'
/** Only services the real dsh runtime provides. `agents` is the agent+session registry; `skills` mounts the built-in worker playbook. */
export const inject = ['agentLoop', 'agents', 'sessions', 'permissionPresets', 'sessionTitle', 'webServer', 'skills']

export async function apply(ctx, config) {
  const runtime = new Runtime(ctx, config)
  ctx.effect(() => async () => { await runtime.stop() })
  await runtime.ready
  ctx.logger?.info?.('fat-fish super agent host ready')
}

export { Runtime }
