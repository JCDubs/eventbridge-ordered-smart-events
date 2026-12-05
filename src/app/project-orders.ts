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
  /** One entry per event, in the order the batch arrived, so the logs show delivery order. */
  events: EventResult[];
}

/**
 * Applies a batch in the order it arrived. On a FIFO subscriber that order matches
 * publish order within each event group, but we still guard on version.
 */
export const projectOrders =
  (store: OrderProjectionStore) =>
  async (events: OrderEvent[]): Promise<BatchOutcome> => {
    const outcome: BatchOutcome = { applied: 0, skipped: 0, events: [] };
    for (const event of events) {
      // Sequential on purpose: parallel writes would throw away the ordering we paid for.
      const saved = await store.saveIfNewer(event);
      const result = saved ? 'applied' : 'skipped';
      outcome[result] += 1;
      outcome.events.push({ orderId: event.entityId, version: event.version, result });
    }
    return outcome;
  };
