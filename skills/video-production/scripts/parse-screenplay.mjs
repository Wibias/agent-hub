import { parseScreenplay } from '@screenplay-kit/core';
import { validateBreakdownDocument } from '@screenplay-kit/schema';
import { basename } from 'node:path';
import { readFile } from 'node:fs/promises';

const fileName = basename(process.argv[2]);
if (!/\.(fountain|fdx)$/i.test(fileName)) throw new Error('Expected Fountain or FDX');
const text = await readFile(process.argv[2], 'utf8');
const doc = await parseScreenplay({ fileName, text });
if (!validateBreakdownDocument(doc).valid || !doc.scenes.length) throw new Error('Review screenplay format');
console.log(JSON.stringify(doc.scenes.map(({ slugline, blocks }) => ({ slugline, blocks }))));
