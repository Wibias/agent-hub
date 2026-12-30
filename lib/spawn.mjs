import { execFile as nativeExecFile, execFileSync as nativeExecFileSync, spawn as nativeSpawn, spawnSync as nativeSpawnSync } from 'node:child_process';
import { win32 } from 'node:path';

function directOptions(file, options) {
  if (options.shell !== undefined && options.shell !== false) {
    throw new TypeError('The direct process wrapper does not permit shell execution');
  }
  if (process.platform === 'win32' && /\.(?:cmd|bat)$/i.test(win32.extname(file))) {
    throw new TypeError('Use a native executable instead of a Windows batch shim');
  }
  return { ...options, windowsHide: options.windowsHide ?? true, shell: false };
}

export function execFile(file, args, options, callback) {
  return nativeExecFile(file, args, directOptions(file, options), callback);
}

export function execFileSync(file, args = [], options = {}) {
  return nativeExecFileSync(file, args, directOptions(file, options));
}

export function spawn(file, args = [], options = {}) {
  return nativeSpawn(file, args, directOptions(file, options));
}

export function spawnSync(file, args = [], options = {}) {
  return nativeSpawnSync(file, args, directOptions(file, options));
}
