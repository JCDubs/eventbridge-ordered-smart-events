// src/app/audit-orders.ts
import { OrderEvent } from '../domain/order-event';
import { OrderAuditStore } from '../ports/order-audit-store';
import { BatchOutcome } from './project-orders';

/** The audit trail doesn't care about arrival order: it stores every version once. */
export const auditOrders =
  (store: OrderAuditStore) =>
  async (events: OrderEvent[]): Promise<BatchOutcome> => {
    const results = await Promise.all(events.map((event) => store.append(event)));
    const applied = results.filter(Boolean).length;
    return {
      applied,
      skipped: results.length - applied,
      events: events.map((event, i) => ({
        orderId: event.entityId,
        version: event.version,
        result: results[i] ? 'applied' : 'skipped',
      })),
    };
  };
