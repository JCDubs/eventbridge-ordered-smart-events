// src/adapters/dynamodb-order-projection-store.ts
import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { OrderEvent } from '../domain/order-event';
import { OrderProjectionStore } from '../ports/order-projection-store';

export class DynamoDbOrderProjectionStore implements OrderProjectionStore {
  constructor(
    private readonly ddb: DynamoDBDocumentClient,
    private readonly tableName: string,
  ) {}

  async saveIfNewer(event: OrderEvent): Promise<boolean> {
    try {
      await this.ddb.send(
        new UpdateCommand({
          TableName: this.tableName,
          Key: { orderId: event.entityId },
          UpdateExpression: 'SET #data = :data, #version = :version, #updatedAt = :updatedAt',
          // Still guard on version: replays, redrives and retries don't respect order.
          ConditionExpression: 'attribute_not_exists(#version) OR #version < :version',
          ExpressionAttributeNames: {
            '#data': 'data',
            '#version': 'version',
            '#updatedAt': 'updatedAt',
          },
          ExpressionAttributeValues: {
            ':data': event.data,
            ':version': event.version,
            ':updatedAt': event.updatedAt,
          },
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
