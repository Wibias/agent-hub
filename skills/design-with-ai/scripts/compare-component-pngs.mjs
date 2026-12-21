import { readFileSync, writeFileSync } from 'node:fs';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';

try {
  const [baseline, candidate, diff, ...extra] = process.argv.slice(2);
  if (!baseline || !candidate || extra.length) {
    throw new Error('Usage: node compare-component-pngs.mjs baseline.png candidate.png [new-diff.png]');
  }
  const expected = PNG.sync.read(readFileSync(baseline));
  const actual = PNG.sync.read(readFileSync(candidate));
  const { width, height } = expected;
  if (actual.width !== width || actual.height !== height) {
    console.log(JSON.stringify({ baseline: [width, height], candidate: [actual.width, actual.height] }));
    process.exitCode = 1;
  } else {
    const output = diff && new PNG({ width, height });
    const changedPixels = pixelmatch(expected.data, actual.data, output ? output.data : null, width, height, {
      threshold: 0,
      includeAA: true,
    });
    if (output) writeFileSync(diff, PNG.sync.write(output), { flag: 'wx' });
    console.log(JSON.stringify({ width, height, changedPixels }));
    process.exitCode = changedPixels === 0 ? 0 : 1;
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
