import { STAKE_EVENT_STATE, parseStakeEventState } from '@/components/StakedNode/state';
import type { Stake } from '@session/staking-api-js/schema';
import { useSyncExternalStore } from 'react';

/** A node whose transaction went through, and the state its card waits for the backend to report. */
type AwaitedNodeState = {
  contractId: number;
  state: STAKE_EVENT_STATE.EXIT_REQUESTED | STAKE_EVENT_STATE.EXITED;
  expiresAt: number;
};

/**
 * The backend records a node's contract event within seconds of its block. Past this, polling goes back to its usual
 * pace: each poll downloads every node's BLS key.
 */
const AWAIT_WINDOW_MS = 2 * 60 * 1000;

let awaited: ReadonlyArray<AwaitedNodeState> = [];
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const snapshot = () => awaited;
const EMPTY: ReadonlyArray<AwaitedNodeState> = [];

/** Asks the stakes list to poll quickly until the backend reports the node in `state`. */
export function awaitNodeState(contractId: number, state: AwaitedNodeState['state']) {
  awaited = [
    ...awaited.filter((entry) => entry.contractId !== contractId),
    { contractId, state, expiresAt: Date.now() + AWAIT_WINDOW_MS },
  ];
  for (const listener of listeners) listener();
}

export function useAwaitedNodeStates() {
  return useSyncExternalStore(subscribe, snapshot, () => EMPTY);
}

/** Whether a node is still waited for in `stakes`: an exited node may also leave the list. */
export function isNodeStateAwaited(
  entry: AwaitedNodeState,
  stakes: ReadonlyArray<Stake>,
  now = Date.now()
) {
  if (entry.expiresAt <= now) return false;
  const stake = stakes.find((candidate) => candidate.contract_id === entry.contractId);
  if (!stake) return entry.state !== STAKE_EVENT_STATE.EXITED;
  return parseStakeEventState(stake) < entry.state;
}
