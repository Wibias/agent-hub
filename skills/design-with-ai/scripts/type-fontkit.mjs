import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';

const kit = createRequire(resolve('optional/package.json'))('fontkit');
const sample = 'AVATAR office – Grüße aus Köln';
const results = {};
for (const name of ['good','missing','layout']) {
  const font = kit.openSync('evidence/'+name+'.woff2');
  const absent = [...sample].filter(c=>!font.hasGlyphForCodePoint(c.codePointAt(0)));
  const widths = [400,750].map(w=>font.getVariation({wght:w}).layout(sample).advanceWidth);
  results[name] = {absent, widths, axes:font.variationAxes};
  assert.deepEqual(absent,name==='missing'?['ü','ß','ö']:[]);
  assert.notEqual(widths[0],widths[1]);
}
writeFileSync('evidence/fontkit.json',JSON.stringify(results,null,2));
console.log(results);
