import { closeSync, unlinkSync } from 'node:fs';

// Cleanup must still attempt both operations without masking the first error.
export function releaseInstallLock(fd, lockPath) {
  const errors = [];
  try {
    closeSync(fd);
  } catch (error) {
    errors.push(error);
  }
  try {
    unlinkSync(lockPath);
  } catch (error) {
    if (error?.code !== 'ENOENT') errors.push(error);
  }
  if (errors.length === 1) throw errors[0];
  if (errors.length > 1) throw new AggregateError(errors, 'Failed to release memory hook install lock');
}
