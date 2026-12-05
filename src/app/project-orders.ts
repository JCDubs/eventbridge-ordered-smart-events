// src/app/project-orders.ts
import { OrderEvent } from '../domain/order-event';
import { OrderProjectionStore } from '../ports/order-projection-store';

export interface EventResult {
  orderId: string;
  version: number;
  result: 'applied' | 'skipped';
}

export interface BatchOutcome {
  applied: number;
  skipped: number;
  /** One entry per event, in the order it was handled, so the logs show arrival order. */
  events: EventResult[];
}

export const toBatchOutcome = (events: OrderEvent[], saved: boolean[]): BatchOutcome => {
  const results: EventResult[] = events.map((event, i) => ({
    orderId: event.entityId,
    version: event.version,
    result: saved[i] ? 'applied' : 'skipped',
  }));
  const applied = saved.filter(Boolean).length;
  return { applied, skipped: saved.length - applied, events: results };
};

/**
 * Applies a batch in the order it arrived. On a FIFO subscriber that order matches
 * publish order within each event group, but we still guard on version.
 */
export const projectOrders =
  (store: OrderProjectionStore) =>
  async (events: OrderEvent[]): Promise<BatchOutcome> => {
    const saved: boolean[] = [];
    for (const event of events) {
      // Sequential on purpose: parallel writes would throw away the ordering we paid for.
      saved.push(await store.saveIfNewer(event));
    }
    return toBatchOutcome(events, saved);
  };
