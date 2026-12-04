// src/handlers/audit-order.ts
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { DynamoDbOrderAuditStore } from '../adapters/dynamodb-order-audit-store';
import { parseOrderEvents } from '../adapters/subscriber-payload';
import { auditOrders } from '../app/audit-orders';

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const run = auditOrders(new DynamoDbOrderAuditStore(ddb, process.env.AUDIT_TABLE_NAME!));

export const handler = async (payload: unknown) => {
  const outcome = await run(parseOrderEvents(payload));
  console.log(JSON.stringify({ message: 'Audited order events', ...outcome }));
  return outcome;
};
