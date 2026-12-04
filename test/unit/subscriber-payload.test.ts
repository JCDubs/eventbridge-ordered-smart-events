import { parseOrderEvents } from '../../src/adapters/subscriber-payload';
import { anOrderEvent } from '../support/order-event';

const envelope = (detail: unknown) => ({
  version: '0',
  id: 'abc',
  'detail-type': 'OrderCreated',
  source: 'order-service',
  detail,
});

describe('parseOrderEvents', () => {
  it('reads a RAW batch of EventBridge envelopes', () => {
    const events = parseOrderEvents([envelope(anOrderEvent()), envelope(anOrderEvent({ version: 2 }))]);
    expect(events.map((e) => e.version)).toEqual([1, 2]);
  });

  it('reads a WITH_METADATA batch', () => {
    const events = parseOrderEvents([{ Data: envelope(anOrderEvent()), Metadata: {}, SystemMetadata: {} }]);
    expect(events[0].entityId).toBe('order-123');
  });

  it('rejects anything that is not an order event', () => {
    expect(() => parseOrderEvents([envelope({ hello: 'world' })])).toThrow('Payload is not an order event');
  });
});
