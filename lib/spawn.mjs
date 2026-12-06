import { execFile as execFileChild, execFileSync as execFileSyncChild, fork as forkChild, spawn as spawnChild, spawnSync as spawnSyncChild } from 'node:child_process';
import { existsSync } from 'node:fs';
import { win32 } from 'node:path';

const DEFAULT_PATHEXT = '.COM;.EXE;.BAT;.CMD';

function pathValue(env) {
  for (const [key, value] of Object.entries(env ?? {})) {
    if (key.toLowerCase() === 'path') return String(value ?? '');
  }
  return '';
}

export function resolveCommand(command, options = {}, hooks = {}) {
  const platform = hooks.platform ?? process.platform;
  if (platform !== 'win32' || typeof command !== 'string' || /[\\/]/.test(command) || win32.extname(command)) {
    return command;
  }
  const exists = hooks.exists ?? existsSync;
  const pathEnv = hooks.pathEnv ?? pathValue(options.env ?? process.env);
  const pathExt = hooks.pathExt ?? process.env.PATHEXT ?? DEFAULT_PATHEXT;
  for (const entry of String(pathEnv).split(';')) {
    const folder = entry.trim().replace(/^"(.*)"$/, '$1');
    if (!folder) continue;
    for (const extension of String(pathExt).split(';')) {
      if (!extension) continue;
      const suffix = extension.startsWith('.') ? extension : `.${extension}`;
      const candidate = win32.join(folder, command + suffix);
      if (exists(candidate)) return candidate;
    }
  }
  return command;
}

export function spawnOptions(options) {
  return { ...(options ?? {}), windowsHide: true };
}

function splitArgs(args, options) {
  if (typeof args === 'function') return { args: [], options: {}, callback: args };
  if (Array.isArray(args)) {
    if (typeof options === 'function') return { args, options: {}, callback: options };
    return { args, options: options ?? {} };
  }
  if (args && typeof args === 'object') return { args: [], options: args };
  return { args: [], options: options ?? {}, callback: typeof options === 'function' ? options : undefined };
}

export function prepareSpawn(command, args, options, hooks) {
  const call = splitArgs(args, options);
  const resolved = resolveCommand(command, call.options, hooks);
  const next = spawnOptions(call.options);
  const extension = typeof resolved === 'string' ? win32.extname(resolved).toLowerCase() : '';
  if (extension === '.cmd' || extension === '.bat') next.shell = true;
  return { command: resolved, args: call.args, options: next, callback: call.callback };
}

export function spawn(command, args, options) {
  const call = prepareSpawn(command, args, options);
  return spawnChild(call.command, call.args, call.options);
}

export function spawnSync(command, args, options) {
  const call = prepareSpawn(command, args, options);
  return spawnSyncChild(call.command, call.args, call.options);
}

export function execFile(file, args, options, callback) {
  const call = prepareSpawn(file, args, options);
  const done = call.callback ?? (typeof callback === 'function' ? callback : undefined);
  return execFileChild(call.command, call.args, call.options, done);
}

export function execFileSync(file, args, options) {
  const call = prepareSpawn(file, args, options);
  return execFileSyncChild(call.command, call.args, call.options);
}

export function fork(modulePath, args, options) {
  const call = splitArgs(args, options);
  return forkChild(modulePath, call.args, spawnOptions(call.options));
}
