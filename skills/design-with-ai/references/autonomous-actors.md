# Allocate seats and exchange props

Use [gameplay orchestration](gameplay-orchestration.md) for the world and actual contact. Use this example for a small goal search with persistent, contested resources. Copy scripts/goal-planner.mjs and tests/verify-autonomous-actors.mjs into matching folders in a private Node 24 project. Install `npm install --ignore-scripts goap-minimal@1.0.0` and `npm install --ignore-scripts --save-dev fast-check@5.0.1`. [GOAP Minimal](https://github.com/rpsirois/goap-minimal), its astar-minimal dependency and [fast-check](https://github.com/dubzzz/fast-check) are MIT. Both planning and tests run locally.

```js
import { serviceTick } from './scripts/goal-planner.mjs';

const state = { seats: Array(6).fill(null), owners: [null, null] };
const command = { guest: 0, server: 1, open: true };
serviceTick(state, command); // seat
serviceTick(state, command); // handover
serviceTick(state, { ...command, leave: true });
```

Each server owns one reusable cup slot. Null means available. A guest ID is a nonnegative integer. Allocate one shared state per encounter. Serialize commands in stable order at the 30 Hz world tick. Feed open from actual access. Use nextService with boolean open, seated, available and served to preview intent. Commit serviceTick only at an accepted interaction, after reach, current occupancy and grip checks. A departure returns the cup and frees the seat. The example abstracts return travel and does not guarantee fairness. Rotate priority for queues that must avoid starvation.

Keep the search to these four facts and two monotone actions. Execute one step, then replan from live facts. Leave movement to navcat and Rapier and the encounter lifecycle to XState. Inspect Mistreevous decisions when the selected goal changes.

Run `node --test tests/verify-autonomous-actors.mjs`. The test exercises blocked access, saturation and duplicate ownership, then checks 1,000 sequences. Preserve any shrunk counterexample, seed, path, command order and package lock. Replay with the reported seed and path in fc.assert before changing the planner. Add a direct regression and rerun the full generator.
