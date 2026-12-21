# Static analysis

Use Node 24 and run `npm ci` in the repository root.

- `npm run lint`: semantic JavaScript checks (`no-unreachable`, `no-dupe-keys`, `no-unsafe-finally`). Required in the Release core job of `.github/workflows/verify-skill-routing.yml`. Pass paths directly to `npx eslint` for targeted work.
- `npm run check:memory`: diagnostic TypeScript checkJs on memory-engine. Optional. Existing errors are not an acceptance baseline.

`check:memory` is not a required CI gate. Fix actual violations in the owning scope before proposing a permanent check. Do not infer code quality from a global file length or aggregate diagnostic count.
