import { updateOrder } from '../../src/app/update-order';
import { OrderEvent } from '../../src/domain/order-event';
import { OrderEventPublisher } from '../../src/ports/order-event-publisher';
import { OrderRepository } from '../../src/ports/order-repository';

describe('updateOrder', () => {
  const change = { orderId: 'order-1', customerId: 'customer-1', status: 'PAID' as const, total: 10, currency: 'GBP' };

  it('publishes a smart event carrying the saved version and timestamp', async () => {
    const repository: OrderRepository = { save: async () => ({ version: 2, updatedAt: '2026-12-04T10:00:00.000Z' }) };
    const published: OrderEvent[] = [];
    const publisher: OrderEventPublisher = {
      publish: async (event) => {
        published.push(event);
        return 'PUBLISHED';
      },
    };

    const { event, publishOutcome } = await updateOrder(repository, publisher, () => 'evt-1')(change);

    expect(event).toMatchObject({ entityId: 'order-1', version: 2, eventType: 'OrderUpdated', eventId: 'evt-1' });
    expect(published).toEqual([event]);
    expect(publishOutcome).toBe('PUBLISHED');
  });

  it('reports when the bus deduplicated the publish', async () => {
    const repository: OrderRepository = { save: async () => ({ version: 1, updatedAt: '2026-12-04T10:00:00.000Z' }) };
    const publisher: OrderEventPublisher = { publish: async () => 'DEDUPLICATED' };

    const { event, publishOutcome } = await updateOrder(repository, publisher)(change);

    expect(event.eventType).toBe('OrderCreated');
    expect(publishOutcome).toBe('DEDUPLICATED');
  });
});
