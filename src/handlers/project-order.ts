// src/handlers/project-order.ts
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { DynamoDbOrderProjectionStore } from '../adapters/dynamodb-order-projection-store';
import { parseOrderEvents } from '../adapters/subscriber-payload';
import { projectOrders } from '../app/project-orders';

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const run = projectOrders(new DynamoDbOrderProjectionStore(ddb, process.env.PROJECTION_TABLE_NAME!));

// Invoked synchronously (REQUEST_RESPONSE) by the FIFO subscriber.
// Throwing fails the whole delivery, and the subscriber retries it.
export const handler = async (payload: unknown) => {
  const outcome = await run(parseOrderEvents(payload));
  console.log(JSON.stringify({ message: 'Projected order events', ...outcome }));
  return outcome;
};
