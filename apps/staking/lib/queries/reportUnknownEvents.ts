import logger from '@/lib/logger';
import { type ArbitrumEvent, unknownEventNames } from '@session/staking-api-js/schema';

const reported = new Set<string>();

/** Logs each event name this client doesn't know, once per page load. Nothing is derived from such an event. */
export function reportUnknownEvents(events: Array<Pick<ArbitrumEvent, 'name'>>) {
  for (const name of unknownEventNames(events)) {
    if (reported.has(name)) continue;
    reported.add(name);
    logger.warn(`Ignoring the unknown contract event "${name}"`);
  }
}
