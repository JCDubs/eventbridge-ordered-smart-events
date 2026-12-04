// src/adapters/subscriber-payload.ts
import { OrderEvent } from '../domain/order-event';

/**
 * A Custom Event Bus subscriber invokes Lambda with a batch (an array) of events.
 * With the default RAW transformer, each element is the EventBridge envelope that
 * PutEvents produced, so our smart event sits in `detail`. With WITH_METADATA, the
 * envelope is wrapped in `Data`. We accept both, and a single event, to keep the
 * handler honest about what it receives.
 */
type Envelope = { detail?: unknown; Data?: { detail?: unknown } };

export const parseOrderEvents = (payload: unknown): OrderEvent[] => {
  const items = Array.isArray(payload) ? payload : [payload];
  return items.map((item: Envelope) => {
    const detail = item?.Data?.detail ?? item?.detail;
    const event = typeof detail === 'string' ? JSON.parse(detail) : detail;
    if (!event || typeof event !== 'object' || !('entityId' in event) || !('version' in event)) {
      throw new Error('Payload is not an order event');
    }
    return event as OrderEvent;
  });
};
