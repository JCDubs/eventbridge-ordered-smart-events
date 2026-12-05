// src/handlers/update-order.ts
import { EventBridgeV2Client } from '@aws-sdk/client-eventbridgev2';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { deduplicationId, EventBridgeV2OrderEventPublisher } from '../adapters/eventbridge-v2-order-event-publisher';
import { DynamoDbOrderRepository } from '../adapters/dynamodb-order-repository';
import { updateOrder } from '../app/update-order';
import { OrderChange } from '../ports/order-repository';

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const run = updateOrder(
  new DynamoDbOrderRepository(ddb, process.env.ORDERS_TABLE_NAME!),
  new EventBridgeV2OrderEventPublisher(new EventBridgeV2Client({}), process.env.EVENT_BUS_ARN!),
);

export const handler = async (change: OrderChange) => {
  const { event, publishOutcome } = await run(change);
  console.log(
    JSON.stringify({
      message: 'Published order event',
      orderId: event.entityId,
      version: event.version,
      eventType: event.eventType,
      deduplicationId: deduplicationId(event),
      publishOutcome,
    }),
  );
  return event;
};
