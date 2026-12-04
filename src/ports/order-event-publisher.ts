// src/ports/order-event-publisher.ts
import { OrderEvent } from '../domain/order-event';

export type PublishOutcome = 'PUBLISHED' | 'DEDUPLICATED';

export interface OrderEventPublisher {
  publish(event: OrderEvent): Promise<PublishOutcome>;
}
