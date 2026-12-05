// src/adapters/dynamodb-order-repository.ts
import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { OrderChange, OrderRepository } from '../ports/order-repository';

const MAX_ATTEMPTS = 10;

export class DynamoDbOrderRepository implements OrderRepository {
  constructor(
    private readonly ddb: DynamoDBDocumentClient,
    private readonly tableName: string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /**
   * Optimistic locking: read the current version, then write version + 1 only if nobody
   * beat us to it. Concurrent writers retry, so versions never collide, and updatedAt is
   * taken after the read and kept strictly increasing, so it always agrees with version.
   */
  async save(change: OrderChange): Promise<{ version: number; updatedAt: string }> {
    for (let attempt = 1; ; attempt++) {
      const { Item: current } = await this.ddb.send(
        new GetCommand({ TableName: this.tableName, Key: { orderId: change.orderId }, ConsistentRead: true }),
      );
      const previousVersion = (current?.version as number | undefined) ?? 0;
      const version = previousVersion + 1;
      const updatedAt = this.nextTimestamp(current?.updatedAt as string | undefined);

      try {
        await this.ddb.send(
          new UpdateCommand({
            TableName: this.tableName,
            Key: { orderId: change.orderId },
            UpdateExpression:
              'SET #customerId = :customerId, #status = :status, #total = :total, #currency = :currency, #updatedAt = :updatedAt, #version = :version',
            ConditionExpression: previousVersion === 0 ? 'attribute_not_exists(#version)' : '#version = :previousVersion',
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
              ':version': version,
              ...(previousVersion === 0 ? {} : { ':previousVersion': previousVersion }),
            },
          }),
        );
        return { version, updatedAt };
      } catch (error) {
        if (!(error instanceof ConditionalCheckFailedException) || attempt >= MAX_ATTEMPTS) throw error;
        // Another writer got there first: back off briefly and try again with the new version.
        await new Promise((resolve) => setTimeout(resolve, Math.random() * 20 * attempt));
      }
    }
  }

  /** Now, unless the clock hasn't moved past the last write, in which case 1 ms after it. */
  private nextTimestamp(previous?: string): string {
    const now = this.now().getTime();
    const floor = previous ? Date.parse(previous) + 1 : 0;
    return new Date(Math.max(now, floor)).toISOString();
  }
}
