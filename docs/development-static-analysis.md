# Optional static analysis

Use Node 24 and run `npm ci` in the repository root.

- `npm run lint`: semantic JavaScript checks. Pass paths directly to `npx eslint` for targeted work.
- `npm run check:memory`: diagnostic TypeScript checkJs on memory-engine. Existing errors are not an acceptance baseline.

Neither command is currently a required CI gate. Fix actual violations in the owning scope before proposing a permanent check. Do not infer code quality from a global file length or aggregate diagnostic count.
