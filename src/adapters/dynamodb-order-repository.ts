// src/adapters/dynamodb-order-repository.ts
import { DynamoDBDocumentClient, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { OrderChange, OrderRepository } from '../ports/order-repository';

export class DynamoDbOrderRepository implements OrderRepository {
  constructor(
    private readonly ddb: DynamoDBDocumentClient,
    private readonly tableName: string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async save(change: OrderChange): Promise<{ version: number; updatedAt: string }> {
    const updatedAt = this.now().toISOString();
    const result = await this.ddb.send(
      new UpdateCommand({
        TableName: this.tableName,
        Key: { orderId: change.orderId },
        // ADD increments atomically, so concurrent writers never share a version.
        UpdateExpression:
          'SET #customerId = :customerId, #status = :status, #total = :total, #currency = :currency, #updatedAt = :updatedAt ADD #version :one',
        ExpressionAttributeNames: {
          '#customerId': 'customerId',
          '#status': 'status',
          '#total': 'total',
          '#currency': 'currency',
          '#updatedAt': 'updatedAt',
          '#version': 'version',
        },
        ExpressionAttributeValues: {
          ':customerId': change.customerId,
          ':status': change.status,
          ':total': change.total,
          ':currency': change.currency,
          ':updatedAt': updatedAt,
          ':one': 1,
        },
        ReturnValues: 'ALL_NEW',
      }),
    );

    return { version: result.Attributes?.version as number, updatedAt };
  }
}
