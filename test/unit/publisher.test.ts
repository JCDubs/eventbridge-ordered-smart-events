import { EventBridgeV2Client, PutEventsCommand } from '@aws-sdk/client-eventbridgev2';
import {
  deduplicationId,
  EventBridgeV2OrderEventPublisher,
  toPutEventsEntry,
} from '../../src/adapters/eventbridge-v2-order-event-publisher';
import { anOrderEvent } from '../support/order-event';

const busArn = 'arn:aws:events:eu-west-2:111122223333:event-busv2/dev-orders-bus/abcdefghijklmnopqrstuvwxy';

describe('toPutEventsEntry', () => {
  it('groups events by order and deduplicates by order version', () => {
    const entry = toPutEventsEntry(anOrderEvent({ entityId: 'order-9', version: 3 }));

    expect(entry.SystemMetadata).toEqual({ EventGroupId: 'order-9', DeduplicationId: 'order-9-v3' });
    expect(entry.Source).toBe('order-service');
    expect(JSON.parse(entry.Detail!)).toMatchObject({ entityId: 'order-9', version: 3 });
  });
});

describe('EventBridgeV2OrderEventPublisher', () => {
  const sendWith = (output: unknown) => {
    const client = new EventBridgeV2Client({ region: 'eu-west-2' });
    const send = jest.spyOn(client, 'send').mockResolvedValue(output as never);
    return { client, send };
  };

  it('publishes to the bus ARN', async () => {
    const { client, send } = sendWith({ FailedEntryCount: 0, Entries: [{ EventId: 'e1' }] });

    await expect(new EventBridgeV2OrderEventPublisher(client, busArn).publish(anOrderEvent())).resolves.toBe('PUBLISHED');
    const command = send.mock.calls[0][0] as PutEventsCommand;
    expect(command.input.EventBusArn).toBe(busArn);
  });

  it('treats a suppressed duplicate as success', async () => {
    const { client } = sendWith({ FailedEntryCount: 0, Entries: [{ SuccessCode: 'DEDUPLICATED' }] });

    await expect(new EventBridgeV2OrderEventPublisher(client, busArn).publish(anOrderEvent())).resolves.toBe('DEDUPLICATED');
  });

  it('throws when the entry fails', async () => {
    const { client } = sendWith({ FailedEntryCount: 1, Entries: [{ ErrorCode: 'ThrottlingException' }] });

    await expect(new EventBridgeV2OrderEventPublisher(client, busArn).publish(anOrderEvent())).rejects.toThrow(
      /ThrottlingException/,
    );
  });
});

describe('deduplicationId', () => {
  it('matches the DeduplicationId sent to the bus', () => {
    const event = anOrderEvent({ version: 7 });
    expect(toPutEventsEntry(event).SystemMetadata?.DeduplicationId).toBe(deduplicationId(event));
  });
});
