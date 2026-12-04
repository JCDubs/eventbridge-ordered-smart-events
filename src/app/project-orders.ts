// src/app/project-orders.ts
import { OrderEvent } from '../domain/order-event';
import { OrderProjectionStore } from '../ports/order-projection-store';

export interface BatchOutcome {
  applied: number;
  skipped: number;
}

/**
 * Applies a batch in the order it arrived. On a FIFO subscriber that order matches
 * publish order within each event group, but we still guard on version.
 */
export const projectOrders =
  (store: OrderProjectionStore) =>
  async (events: OrderEvent[]): Promise<BatchOutcome> => {
    const outcome: BatchOutcome = { applied: 0, skipped: 0 };
    for (const event of events) {
      // Sequential on purpose: parallel writes would throw away the ordering we paid for.
      const saved = await store.saveIfNewer(event);
      outcome[saved ? 'applied' : 'skipped'] += 1;
    }
    return outcome;
  };
