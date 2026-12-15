import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

export function defaultCodexHome(env = process.env) {
  const configuredHome = env.CODEX_HOME?.trim();
  return configuredHome ? resolve(configuredHome) : join(homedir(), '.codex');
}
