import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { DynamoDbOrderRepository } from '../../src/adapters/dynamodb-order-repository';

type Row = { version: number; updatedAt: string };

/** Just enough of DynamoDB to honour the repository's version condition, with a yield between calls. */
const fakeTable = () => {
  const rows = new Map<string, Row>();
  const client = {
    send: async (command: GetCommand | UpdateCommand) => {
      await new Promise((resolve) => setImmediate(resolve));
      const orderId = command.input.Key?.orderId as string;
      if (command instanceof GetCommand) return { Item: rows.get(orderId) };

      const values = command.input.ExpressionAttributeValues!;
      const current = rows.get(orderId)?.version;
      const expected = values[':previousVersion'];
      if (expected === undefined ? current !== undefined : current !== expected) {
        throw new ConditionalCheckFailedException({ message: 'conflict', $metadata: {} });
      }
      rows.set(orderId, { version: values[':version'], updatedAt: values[':updatedAt'] });
      return {};
    },
  };
  return { rows, client: client as unknown as DynamoDBDocumentClient };
};

const change = { orderId: 'order-1', customerId: 'customer-1', status: 'PAID' as const, total: 10, currency: 'GBP' };

describe('DynamoDbOrderRepository', () => {
  it('gives concurrent writers distinct versions with timestamps in the same order', async () => {
    const { client } = fakeTable();
    // A frozen clock is the worst case: every writer reads the same time.
    const repository = new DynamoDbOrderRepository(client, 'orders', () => new Date('2026-12-05T19:00:00.000Z'));

    const saved = await Promise.all(Array.from({ length: 5 }, () => repository.save(change)));

    const byVersion = [...saved].sort((a, b) => a.version - b.version);
    expect(byVersion.map((s) => s.version)).toEqual([1, 2, 3, 4, 5]);
    const times = byVersion.map((s) => Date.parse(s.updatedAt));
    times.slice(1).forEach((time, i) => expect(time).toBeGreaterThan(times[i]));
  });

  it('uses the current time when the clock is ahead of the last write', async () => {
    const { client } = fakeTable();
    let now = Date.parse('2026-12-05T19:00:00.000Z');
    const repository = new DynamoDbOrderRepository(client, 'orders', () => new Date((now += 1000)));

    await repository.save(change);
    await expect(repository.save(change)).resolves.toEqual({ version: 2, updatedAt: '2026-12-05T19:00:02.000Z' });
  });
});
