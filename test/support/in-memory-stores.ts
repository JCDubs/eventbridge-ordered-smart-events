// test/support/in-memory-stores.ts
import { isNewer, OrderEvent } from '../../src/domain/order-event';
import { OrderAuditStore } from '../../src/ports/order-audit-store';
import { OrderProjectionStore } from '../../src/ports/order-projection-store';

export class InMemoryProjectionStore implements OrderProjectionStore {
  readonly items = new Map<string, OrderEvent>();

  async saveIfNewer(event: OrderEvent): Promise<boolean> {
    if (!isNewer(event, this.items.get(event.entityId)?.version)) return false;
    this.items.set(event.entityId, event);
    return true;
  }
}

export class InMemoryAuditStore implements OrderAuditStore {
  readonly items = new Map<string, OrderEvent>();

  async append(event: OrderEvent): Promise<boolean> {
    const key = `${event.entityId}#${event.version}`;
    if (this.items.has(key)) return false;
    this.items.set(key, event);
    return true;
  }
}
