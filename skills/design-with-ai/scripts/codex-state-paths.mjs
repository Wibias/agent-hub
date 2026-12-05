import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

export function codexSessionHome() {
  const configured = process.env.CODEX_HOME?.trim();
  return configured ? resolve(configured) : join(homedir(), '.codex');
}

export function designSessionRoot() {
  return join(codexSessionHome(), 'design-with-ai');
}

// Keep existing project locks shared across Codex homes. CODEX_HOME is not
// an authority selector and must never make an armed project look unarmed.
export function designProjectAuthorityRoot() {
  return join(homedir(), '.codex', 'design-with-ai', 'pre-edit');
}
