import { auditOrders } from '../../src/app/audit-orders';
import { projectOrders } from '../../src/app/project-orders';
import { anOrderEvent } from '../support/order-event';
import { InMemoryAuditStore, InMemoryProjectionStore } from '../support/in-memory-stores';

const v1 = anOrderEvent({ version: 1 });
const v2 = anOrderEvent({ version: 2, eventId: 'evt-2', eventType: 'OrderUpdated', data: { ...v1.data, status: 'PAID' } });
const v3 = anOrderEvent({ version: 3, eventId: 'evt-3', eventType: 'OrderUpdated', data: { ...v1.data, status: 'SHIPPED' } });

describe('projectOrders', () => {
  it('applies in-order events', async () => {
    const store = new InMemoryProjectionStore();

    await expect(projectOrders(store)([v1, v2, v3])).resolves.toMatchObject({ applied: 3, skipped: 0 });
    expect(store.items.get('order-123')?.data.status).toBe('SHIPPED');
  });

  it('skips a stale event replayed after newer state (e.g. a DLQ redrive)', async () => {
    const store = new InMemoryProjectionStore();
    await projectOrders(store)([v1, v2, v3]);

    await expect(projectOrders(store)([v2])).resolves.toEqual({
      applied: 0,
      skipped: 1,
      events: [{ orderId: 'order-123', version: 2, result: 'skipped' }],
    });
    expect(store.items.get('order-123')?.version).toBe(3);
  });

  it('still lands on the latest state when events arrive out of order', async () => {
    const store = new InMemoryProjectionStore();

    const outcome = await projectOrders(store)([v3, v1, v2]);
    expect(outcome.events.map((e) => [e.version, e.result])).toEqual([
      [3, 'applied'],
      [1, 'skipped'],
      [2, 'skipped'],
    ]);
    expect(store.items.get('order-123')?.data.status).toBe('SHIPPED');
    // Reports each event in arrival order, so the logs show what came when.
    expect(outcome.events.map((e) => `v${e.version}:${e.result}`)).toEqual(['v3:applied', 'v1:skipped', 'v2:skipped']);
  });
});

describe('auditOrders', () => {
  it('stores every version once, whatever the arrival order', async () => {
    const store = new InMemoryAuditStore();

    await expect(auditOrders(store)([v2, v1, v3, v2])).resolves.toMatchObject({ applied: 3, skipped: 1 });
    expect([...store.items.keys()].sort()).toEqual(['order-123#1', 'order-123#2', 'order-123#3']);
  });
});
