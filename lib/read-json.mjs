import { readFileSync } from 'node:fs';

export function readJson(path, label) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new Error(`${label} is invalid JSON: ${path}: ${error.message}`);
  }
}
