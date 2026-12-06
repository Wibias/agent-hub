import { execFileSync as nativeExecFileSync } from 'node:child_process';
import { win32 } from 'node:path';

export function execFileSync(file, args = [], options = {}) {
  if (options.shell !== undefined && options.shell !== false) {
    throw new TypeError('The direct process wrapper does not permit shell execution');
  }
  if (process.platform === 'win32' && /\.(?:cmd|bat)$/i.test(win32.extname(file))) {
    throw new TypeError('Use a native executable instead of a Windows batch shim');
  }
  return nativeExecFileSync(file, args, { ...options, windowsHide: options.windowsHide ?? true, shell: false });
}
