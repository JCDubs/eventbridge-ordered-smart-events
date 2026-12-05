import { App, Validations } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { AwsSolutionsChecks } from 'cdk-nag';
import { acknowledgeNagFindings } from '../../lib/nag-acknowledgements';
import { OrderEventsStack } from '../../lib/order-events-stack';

const build = () => {
  const app = new App();
  const stack = new OrderEventsStack(app, 'test-order-events', { stage: 'test' });
  return { app, stack, template: Template.fromStack(stack) };
};

describe('OrderEventsStack', () => {
  const { template } = build();

  it('creates an enhanced event bus with retention for replay', () => {
    template.hasResourceProperties('AWS::EventsV2::EventBus', {
      Name: 'test-orders-bus',
      StorageConfiguration: { RetentionPeriodInDays: 30 },
    });
  });

  it('subscribes the projection as FIFO with synchronous Lambda invocation', () => {
    template.hasResourceProperties('AWS::EventsV2::Subscriber', {
      Name: 'test-order-projection',
      Type: 'FIFO',
      InvokeConfiguration: Match.objectLike({ LambdaParameters: { InvocationType: 'REQUEST_RESPONSE' } }),
      OnFailureConfiguration: { Arn: Match.anyValue() },
    });
  });

  it('gives the FIFO subscriber a FIFO dead-letter queue and the UNORDERED one a standard queue', () => {
    template.resourcePropertiesCountIs('AWS::SQS::Queue', { FifoQueue: true }, 1);
    template.resourceCountIs('AWS::SQS::Queue', 2);
  });

  it('subscribes the audit trail as UNORDERED', () => {
    template.hasResourceProperties('AWS::EventsV2::Subscriber', { Name: 'test-order-audit', Type: 'UNORDERED' });
  });

  it('lets the order service publish with events:PutEvents', () => {
    template.hasResourceProperties('AWS::IAM::Policy', {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({ Action: 'events:PutEvents', Resource: { 'Fn::GetAtt': ['OrdersEventBus', 'EventBusArn'] } }),
        ]),
      },
    });
  });
});

describe('cdk-nag', () => {
  it('passes AwsSolutions checks', () => {
    const { app, stack } = build();
    acknowledgeNagFindings(stack);
    Validations.of(app).addPlugins(new AwsSolutionsChecks(app));

    expect(() => app.synth()).not.toThrow();
  });
});
