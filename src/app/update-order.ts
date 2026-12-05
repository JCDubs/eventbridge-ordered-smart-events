// src/app/update-order.ts
import { randomUUID } from 'node:crypto';
import { ORDER_EVENT_SOURCE, OrderEvent } from '../domain/order-event';
import { OrderEventPublisher, PublishOutcome } from '../ports/order-event-publisher';
import { OrderChange, OrderRepository } from '../ports/order-repository';

export interface UpdateOrderResult {
  event: OrderEvent;
  /** DEDUPLICATED means the bus had already seen this DeduplicationId in the last 5 minutes. */
  outcome: PublishOutcome;
}

export const updateOrder =
  (repository: OrderRepository, publisher: OrderEventPublisher, newId: () => string = randomUUID) =>
  async (change: OrderChange): Promise<UpdateOrderResult> => {
    const { version, updatedAt } = await repository.save(change);

    const event: OrderEvent = {
      eventId: newId(),
      entityId: change.orderId,
      version,
      updatedAt,
      eventType: version === 1 ? 'OrderCreated' : 'OrderUpdated',
      source: ORDER_EVENT_SOURCE,
      data: {
        customerId: change.customerId,
        status: change.status,
        total: change.total,
        currency: change.currency,
      },
    };

    // Note: saving then publishing is a dual write. See the README for why that's out of scope here.
    const outcome = await publisher.publish(event);
    return { event, outcome };
  };
