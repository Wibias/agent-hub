import { spawnSync } from 'node:child_process';
import { existsSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';

function projectJson(root, argument) {
  if (!argument.endsWith('.json') || /[*?]/u.test(argument)) {
    throw new Error('Use an explicit .json file path for the config and each token input.');
  }
  const file = realpathSync(resolve(root, argument));
  const inside = relative(root, file);
  if (inside === '..' || inside.startsWith(`..${sep}`) || isAbsolute(inside) ||
      !file.endsWith('.json') || !statSync(file).isFile()) {
    throw new Error(`Expected a project-local JSON file: ${argument}`);
  }
  return file;
}

try {
  const [config, ...inputs] = process.argv.slice(2);
  if (!config || inputs.length === 0) {
    throw new Error('Usage: node component-token-lint.mjs config.json tokens.json [more.json]');
  }
  const root = realpathSync(process.cwd());
  const configPath = projectJson(root, config);
  const tokenPaths = inputs.map(input => projectJson(root, input));
  const cli = join(root, 'node_modules', 'open-design-tokens', 'dist', 'cli.js');
  if (!existsSync(cli)) throw new Error('Install the reviewed open-design-tokens package in this project.');
  const child = spawnSync(process.execPath, [
    cli, '--config', configPath, '--format', 'json', '--', ...tokenPaths,
  ], {
    cwd: root,
    env: { ...process.env, DO_NOT_TRACK: '1' },
    stdio: 'inherit',
  });
  if (child.error) throw child.error;
  if (child.status === null) throw new Error(`Token lint stopped: ${child.signal ?? 'no exit status'}`);
  process.exitCode = child.status;
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
