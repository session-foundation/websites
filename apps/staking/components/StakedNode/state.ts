import {
  ARBITRUM_EVENT,
  CONTRIBUTION_CONTRACT_STATUS,
  EXIT_TYPE,
} from '@session/staking-api-js/enums';
import type {
  ContributionContract,
  ContributionContractNotReady,
  Stake,
} from '@session/staking-api-js/schema';

import { DEBUG_ASSERT } from '@session/util-js/assert';
import { isEventArraySorted } from '../../hooks/parseEvents';

export enum STAKE_EVENT_STATE {
  UNKNOWN = 0,
  ACTIVE = 1,
  EXIT_REQUESTED = 2,
  EXITED = 3,
}

const STATE_EVENTS = new Set<string>([
  ARBITRUM_EVENT.NewSeededServiceNode,
  ARBITRUM_EVENT.NewSeededServiceNode,
  ARBITRUM_EVENT.NewServiceNodeV2,
  ARBITRUM_EVENT.NewServiceNodeV3,
  ARBITRUM_EVENT.ServiceNodeExitRequest,
  ARBITRUM_EVENT.ServiceNodeExitRequestV2,
  ARBITRUM_EVENT.ServiceNodeExit,
  ARBITRUM_EVENT.ServiceNodeExitV2,
  ARBITRUM_EVENT.ServiceNodeLiquidated,
  ARBITRUM_EVENT.ServiceNodeLiquidatedV2,
]);

export function parseStakeEventState(stake: Stake) {
  const stateEvents = stake.events.filter((event) => STATE_EVENTS.has(event.name));
  DEBUG_ASSERT(() => isEventArraySorted(stateEvents), 'Stake events are not pre-sorted');
  const latestEvent = stateEvents[0];
  if (!latestEvent) return STAKE_EVENT_STATE.UNKNOWN;

  switch (latestEvent.name) {
    case ARBITRUM_EVENT.NewSeededServiceNode:
    case ARBITRUM_EVENT.NewServiceNodeV2:
    case ARBITRUM_EVENT.NewServiceNodeV3:
      return STAKE_EVENT_STATE.ACTIVE;
    case ARBITRUM_EVENT.ServiceNodeExitRequest:
    case ARBITRUM_EVENT.ServiceNodeExitRequestV2:
      return STAKE_EVENT_STATE.EXIT_REQUESTED;
    case ARBITRUM_EVENT.ServiceNodeExit:
    case ARBITRUM_EVENT.ServiceNodeExitV2:
    case ARBITRUM_EVENT.ServiceNodeLiquidated:
    case ARBITRUM_EVENT.ServiceNodeLiquidatedV2:
      return STAKE_EVENT_STATE.EXITED;
    default:
      return STAKE_EVENT_STATE.UNKNOWN;
  }
}

export enum STAKE_STATE {
  /** @see {STAKE_EVENT_STATE.EXITED}
   *
   * To determine if the stake was exited by `unlock` or `deregistration`, use {@link isStakeDeregistered}
   * */
  EXITED = 'Exited',
  /** @see {STAKE_EVENT_STATE.EXIT_REQUESTED} */
  AWAITING_EXIT = 'Ready To Exit',
  /**
   * If a stake is in the `deregistered` state, it means that the node has been deregistered by the network. All states are mutually exclusive, so it can't also be {@link STAKE_STATE.EXITED}.
   */
  DEREGISTERED = 'Deregistered',
  /** @see {STAKE_EVENT_STATE.ACTIVE}
   * and`active = true */
  RUNNING = 'Running',
  /** @see {STAKE_EVENT_STATE.ACTIVE}
   * and`active = false */
  DECOMMISSIONED = 'Decommissioned',
  /** Unknown state */
  UNKNOWN = 'Unknown',
}

export function isStakeDeregistered(stake: Stake) {
  return !!(
    stake.exit_type === EXIT_TYPE.DEREGISTER &&
    stake.deregistration_height &&
    stake.deregistration_height > 0
  );
}

export function isStakeRequestingExit(stake: Stake) {
  const eventState = parseStakeEventState(stake);
  return eventState === STAKE_EVENT_STATE.EXIT_REQUESTED;
}

export function isStakeReadyToExit(stake: Stake, blockHeight: number) {
  const eventState = parseStakeEventState(stake);
  return (
    eventState === STAKE_EVENT_STATE.EXIT_REQUESTED &&
    stake.requested_unlock_height &&
    stake.requested_unlock_height < blockHeight
  );
}

export function parseStakeState(stake: Stake, blockHeight: number) {
  const eventState = parseStakeEventState(stake);

  if (isStakeDeregistered(stake)) {
    return STAKE_STATE.DEREGISTERED;
  }

  if (eventState === STAKE_EVENT_STATE.EXITED) {
    return STAKE_STATE.EXITED;
  }

  if (eventState === STAKE_EVENT_STATE.EXIT_REQUESTED) {
    return isStakeReadyToExit(stake, blockHeight) ? STAKE_STATE.AWAITING_EXIT : STAKE_STATE.RUNNING;
  }

  if (eventState === STAKE_EVENT_STATE.ACTIVE) {
    return stake.active ? STAKE_STATE.RUNNING : STAKE_STATE.DECOMMISSIONED;
  }

  return STAKE_STATE.UNKNOWN;
}

export enum STAKE_CONTRACT_STATE {
  AWAITING_OPERATOR_ACTIVATION = 'Awaiting Operator Activation',
  // NOTE: only show a joining contract if there is no related stake from the stakes list
  JOINING = 'Joining',
  AWAITING_CONTRIBUTORS = 'Awaiting Contributors',
  AWAITING_OPERATOR_CONTRIBUTION = 'Awaiting Operator Contribution',
  UNKNOWN = 'Unknown',
}

export function parseStakeContractState(
  contract: ContributionContract | ContributionContractNotReady
) {
  switch (contract.status) {
    case CONTRIBUTION_CONTRACT_STATUS.WaitForOperatorContrib:
      return STAKE_CONTRACT_STATE.AWAITING_OPERATOR_CONTRIBUTION;
    case CONTRIBUTION_CONTRACT_STATUS.OpenForPublicContrib:
      return STAKE_CONTRACT_STATE.AWAITING_CONTRIBUTORS;
    case CONTRIBUTION_CONTRACT_STATUS.WaitForFinalized:
      return STAKE_CONTRACT_STATE.AWAITING_OPERATOR_ACTIVATION;
    case CONTRIBUTION_CONTRACT_STATUS.Finalized:
      return STAKE_CONTRACT_STATE.JOINING;
    default:
      return STAKE_CONTRACT_STATE.UNKNOWN;
  }
}
