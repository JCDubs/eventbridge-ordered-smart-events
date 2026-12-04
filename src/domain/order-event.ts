// src/domain/order-event.ts
export type OrderStatus = 'CREATED' | 'PAID' | 'SHIPPED' | 'CANCELLED';

export type OrderEventType = 'OrderCreated' | 'OrderUpdated';

/**
 * A smart event: self-describing and version-aware.
 * Consumers can work out whether it is new, a duplicate or stale
 * without relying on the bus to deliver it in order.
 */
export interface OrderEvent {
  eventId: string;
  entityId: string;
  version: number;
  updatedAt: string;
  eventType: OrderEventType;
  source: 'order-service';
  data: {
    customerId: string;
    status: OrderStatus;
    total: number;
    currency: string;
  };
}

export const ORDER_EVENT_SOURCE = 'order-service';

export const isNewer = (incoming: Pick<OrderEvent, 'version'>, storedVersion?: number): boolean =>
  storedVersion === undefined || incoming.version > storedVersion;
