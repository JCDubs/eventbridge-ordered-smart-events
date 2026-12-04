// src/ports/order-audit-store.ts
import { OrderEvent } from '../domain/order-event';

export interface OrderAuditStore {
  /** Appends the event to the audit trail. Returns false when it is already there. */
  append(event: OrderEvent): Promise<boolean>;
}
