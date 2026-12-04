import { ARBITRUM_EVENT } from '@session/staking-api-js/enums';
import { type Stake, arbitrumEventSchema, unknownEventNames } from '@session/staking-api-js/schema';
import { STAKE_EVENT_STATE, parseStakeEventState } from '../components/StakedNode/state';

function stakeWith(...names: Array<string>) {
  // Events newest first, as the backend sends them.
  const events = names.map((name, i) => ({ name, block: 100 - i, log_index: 0 }));
  return { events } as unknown as Stake;
}

describe('parseStakeEventState', () => {
  it('treats a node registered after the upgrade as active', () => {
    expect(parseStakeEventState(stakeWith(ARBITRUM_EVENT.NewServiceNodeV3))).toBe(STAKE_EVENT_STATE.ACTIVE);
  });

  it('follows an exit request after a NewServiceNodeV3 registration', () => {
    expect(
      parseStakeEventState(stakeWith(ARBITRUM_EVENT.ServiceNodeExitRequest, ARBITRUM_EVENT.NewServiceNodeV3))
    ).toBe(STAKE_EVENT_STATE.EXIT_REQUESTED);
  });

  it('ignores an event name it does not know', () => {
    expect(parseStakeEventState(stakeWith('EventFromALaterUpgrade', ARBITRUM_EVENT.NewServiceNodeV3))).toBe(
      STAKE_EVENT_STATE.ACTIVE
    );
  });
});

describe('arbitrumEventSchema', () => {
  const event = (name: string) => ({ args: {}, block: 1, log_index: 0, main_arg: null, name, tx: '0x' });

  it('accepts an event name it does not know, and reports it', () => {
    const events = ['EventFromALaterUpgrade', ARBITRUM_EVENT.Finalized, 'EventFromALaterUpgrade'].map((name) =>
      arbitrumEventSchema.parse(event(name))
    );
    expect(unknownEventNames(events)).toEqual(['EventFromALaterUpgrade']);
  });
});
