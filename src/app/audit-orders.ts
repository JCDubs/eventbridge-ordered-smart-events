// src/app/audit-orders.ts
import { OrderEvent } from '../domain/order-event';
import { OrderAuditStore } from '../ports/order-audit-store';
import { BatchOutcome, toBatchOutcome } from './project-orders';

/** The audit trail doesn't care about arrival order: it stores every version once. */
export const auditOrders =
  (store: OrderAuditStore) =>
  async (events: OrderEvent[]): Promise<BatchOutcome> =>
    toBatchOutcome(events, await Promise.all(events.map((event) => store.append(event))));
