// test/support/order-event.ts
import { OrderEvent } from '../../src/domain/order-event';

export const anOrderEvent = (overrides: Partial<OrderEvent> = {}): OrderEvent => ({
  eventId: 'evt-1',
  entityId: 'order-123',
  version: 1,
  updatedAt: '2026-12-04T10:15:00.000Z',
  eventType: 'OrderCreated',
  source: 'order-service',
  data: { customerId: 'customer-42', status: 'CREATED', total: 49.99, currency: 'GBP' },
  ...overrides,
});
