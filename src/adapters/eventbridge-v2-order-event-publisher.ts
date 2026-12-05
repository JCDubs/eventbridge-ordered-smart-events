// src/adapters/eventbridge-v2-order-event-publisher.ts
import {
  EventBridgeV2Client,
  PutEventsCommand,
  PutEventsRequestEntry,
} from '@aws-sdk/client-eventbridgev2';
import { OrderEvent } from '../domain/order-event';
import { OrderEventPublisher, PublishOutcome } from '../ports/order-event-publisher';

/** The same ID toPutEventsEntry sets, for logs and scripts. Keep the two in step. */
export const deduplicationId = (event: Pick<OrderEvent, 'entityId' | 'version'>): string =>
  `${event.entityId}-v${event.version}`;

export const toPutEventsEntry = (event: OrderEvent): PutEventsRequestEntry => ({
  Source: event.source,
  DetailType: event.eventType,
  Detail: JSON.stringify(event),
  Time: new Date(event.updatedAt),
  SystemMetadata: {
    // Ordering key: every event for one order lands in the same event group.
    EventGroupId: event.entityId,
    // Idempotency key: a retried publish of the same version is suppressed for 5 minutes.
    DeduplicationId: `${event.entityId}-v${event.version}`,
  },
});

export class EventBridgeV2OrderEventPublisher implements OrderEventPublisher {
  constructor(
    private readonly client: EventBridgeV2Client,
    private readonly eventBusArn: string,
  ) {}

  async publish(event: OrderEvent): Promise<PublishOutcome> {
    const response = await this.client.send(
      new PutEventsCommand({
        EventBusArn: this.eventBusArn,
        Entries: [toPutEventsEntry(event)],
      }),
    );

    const [result] = response.Entries ?? [];
    if (response.FailedEntryCount || result?.ErrorCode) {
      throw new Error(`Failed to publish ${event.eventId}: ${result?.ErrorCode} ${result?.ErrorMessage}`);
    }

    return result?.SuccessCode === 'DEDUPLICATED' ? 'DEDUPLICATED' : 'PUBLISHED';
  }
}
