import { Action, Agent, Goal } from 'goap-minimal';

export function nextService({ open, seated, available, served }) {
  if (![open, seated, available, served].every(x => typeof x === 'boolean')) {
    throw new TypeError('Expected boolean observations');
  }
  if (served) return 'done';
  const agent = new Agent({ open, seated, available, served });
  agent.addAction(new Action('seat', { open: true, available: true }, { seated: true }));
  agent.addAction(new Action('handover', { open: true, seated: true }, { served: true }));
  agent.addGoal(new Goal('service', { served: true }));
  return agent.plan().plan[0]?.key ?? 'wait';
}

export function serviceTick(state, { guest, server, open, leave = false }) {
  const { seats, owners } = state;
  if (!Number.isSafeInteger(guest) || guest < 0 || !Number.isSafeInteger(server)
      || server < 0 || server >= owners.length || typeof leave !== 'boolean') {
    throw new RangeError('Invalid command');
  }
  const seat = seats.indexOf(guest);
  const free = seats.indexOf(null);
  const cup = owners.indexOf(guest);
  if (leave) {
    if (seat >= 0) seats[seat] = null;
    if (cup >= 0) owners[cup] = null;
    return 'leave';
  }
  const action = nextService({ open, seated: seat >= 0, available: free >= 0, served: cup >= 0 });
  if (action === 'seat') seats[free] = guest;
  if (action === 'handover') {
    if (owners[server] !== null) return 'wait';
    owners[server] = guest;
  }
  return action;
}
