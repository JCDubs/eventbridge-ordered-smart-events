// scripts/check-deduplication.ts
//
// Publishes the same order event twice, through the same publisher the Order service uses,
// and prints what the bus said each time. The second call should come back DEDUPLICATED.
// The AWS CLI has no command for the enhanced bus's PutEvents yet, hence the script.
//
// Usage: npx ts-node scripts/check-deduplication.ts <event-bus-arn> [orderId]
import { randomUUID } from 'node:crypto';
import { EventBridgeV2Client } from '@aws-sdk/client-eventbridgev2';
import {
  deduplicationId,
  EventBridgeV2OrderEventPublisher,
} from '../src/adapters/eventbridge-v2-order-event-publisher';
import { ORDER_EVENT_SOURCE, OrderEvent } from '../src/domain/order-event';

const [eventBusArn, orderId = `dedup-check-${Date.now()}`] = process.argv.slice(2);
if (!eventBusArn) {
  console.error('Usage: npx ts-node scripts/check-deduplication.ts <event-bus-arn> [orderId]');
  process.exit(1);
}

const event: OrderEvent = {
  eventId: randomUUID(),
  entityId: orderId,
  version: 1,
  updatedAt: new Date().toISOString(),
  eventType: 'OrderCreated',
  source: ORDER_EVENT_SOURCE,
  data: { customerId: 'customer-42', status: 'CREATED', total: 49.99, currency: 'GBP' },
};

const main = async () => {
  const publisher = new EventBridgeV2OrderEventPublisher(new EventBridgeV2Client({}), eventBusArn);
  console.log(`DeduplicationId: ${deduplicationId(event)}`);
  console.log(`First publish:  ${await publisher.publish(event)}`);
  console.log(`Second publish: ${await publisher.publish(event)}`);
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
