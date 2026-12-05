// lib/constructs/lambda-subscriber.ts
import { Duration } from 'aws-cdk-lib';
import * as eventsv2 from 'aws-cdk-lib/aws-eventsv2';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import { Construct } from 'constructs';

export type DeliveryType = 'FIFO' | 'UNORDERED';

export interface LambdaSubscriberProps {
  readonly name: string;
  readonly eventBus: eventsv2.CfnEventBus;
  readonly fn: lambda.IFunction;
  readonly type: DeliveryType;
  /** EventBridge event pattern, evaluated against the published event. */
  readonly pattern: Record<string, unknown>;
  readonly maxRetryAttempts?: number;
  readonly maxEventAge?: Duration;
}

/**
 * There's no L2 for AWS::EventsV2::Subscriber yet, so this wraps the L1 with the
 * pieces every Lambda subscriber needs: an invoke role, a dead-letter queue and a retry policy.
 */
export class LambdaSubscriber extends Construct {
  public readonly subscriber: eventsv2.CfnSubscriber;
  public readonly deadLetterQueue: sqs.Queue;

  constructor(scope: Construct, id: string, props: LambdaSubscriberProps) {
    super(scope, id);

    // A FIFO subscriber needs a FIFO dead-letter queue. EventBridge sets each record's
    // MessageGroupId from the event group, so failed events for one order stay in order.
    const fifo = props.type === 'FIFO';
    this.deadLetterQueue = new sqs.Queue(this, 'DeadLetterQueue', {
      fifo,
      contentBasedDeduplication: fifo ? true : undefined,
      retentionPeriod: Duration.days(14),
      enforceSSL: true,
      encryption: sqs.QueueEncryption.SQS_MANAGED,
    });

    const role = new iam.Role(this, 'InvokeRole', {
      assumedBy: new iam.ServicePrincipal('events.amazonaws.com'),
    });
    props.fn.grantInvoke(role);
    this.deadLetterQueue.grantSendMessages(role);

    this.subscriber = new eventsv2.CfnSubscriber(this, 'Subscriber', {
      name: props.name,
      eventBusArn: props.eventBus.attrEventBusArn,
      type: props.type,
      filterConfiguration: {
        filters: [{ scope: 'DATA', pattern: JSON.stringify(props.pattern) }],
      },
      invokeConfiguration: {
        targetArn: props.fn.functionArn,
        roleArn: role.roleArn,
        // Synchronous, so order holds through to our code, not just to Lambda's async queue.
        lambdaParameters: { invocationType: 'REQUEST_RESPONSE' },
      },
      retryPolicy: {
        maxRetryAttempts: props.maxRetryAttempts ?? 5,
        maxEventAgeInSeconds: (props.maxEventAge ?? Duration.hours(1)).toSeconds(),
      },
      onFailureConfiguration: { arn: this.deadLetterQueue.queueArn },
    });
    this.subscriber.node.addDependency(role);
  }
}
