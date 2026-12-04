// src/adapters/dynamodb-order-audit-store.ts
import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';
import { OrderEvent } from '../domain/order-event';
import { OrderAuditStore } from '../ports/order-audit-store';

export class DynamoDbOrderAuditStore implements OrderAuditStore {
  constructor(
    private readonly ddb: DynamoDBDocumentClient,
    private readonly tableName: string,
  ) {}

  async append(event: OrderEvent): Promise<boolean> {
    try {
      await this.ddb.send(
        new PutCommand({
          TableName: this.tableName,
          // The version is the sort key, so history reads back in order whatever the arrival order.
          Item: { ...event, orderId: event.entityId },
          ConditionExpression: 'attribute_not_exists(orderId)',
        }),
      );
      return true;
    } catch (error) {
      if (error instanceof ConditionalCheckFailedException) {
        return false;
      }
      throw error;
    }
  }
}
