// src/ports/order-projection-store.ts
import { OrderEvent } from '../domain/order-event';

export interface OrderProjectionStore {
  /** Saves the event's state if it is newer than what is stored. Returns false when skipped. */
  saveIfNewer(event: OrderEvent): Promise<boolean>;
}
