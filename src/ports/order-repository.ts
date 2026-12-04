// src/ports/order-repository.ts
import { OrderEvent } from '../domain/order-event';

export interface OrderChange {
  orderId: string;
  customerId: string;
  status: OrderEvent['data']['status'];
  total: number;
  currency: string;
}

export interface OrderRepository {
  /** Atomically saves the change, increments the version and returns the new state. */
  save(change: OrderChange): Promise<{ version: number; updatedAt: string }>;
}
