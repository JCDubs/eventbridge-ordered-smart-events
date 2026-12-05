// lib/order-events-stack.ts
import { Duration, RemovalPolicy, Stack, StackProps } from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as eventsv2 from 'aws-cdk-lib/aws-eventsv2';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction, NodejsFunctionProps } from 'aws-cdk-lib/aws-lambda-nodejs';
import * as logs from 'aws-cdk-lib/aws-logs';
import { Construct } from 'constructs';
import * as path from 'node:path';
import { LambdaSubscriber } from './constructs/lambda-subscriber';

export interface OrderEventsStackProps extends StackProps {
  readonly stage: string;
}

export class OrderEventsStack extends Stack {
  constructor(scope: Construct, id: string, props: OrderEventsStackProps) {
    super(scope, id, props);
    const { stage } = props;

    // The enhanced custom event bus. L1 only for now: there's no L2 in aws-cdk-lib yet.
    const eventBus = new eventsv2.CfnEventBus(this, 'OrdersEventBus', {
      name: `${stage}-orders-bus`,
      description: 'Order events, ordered per order and deduplicated at publish time',
      storageConfiguration: { retentionPeriodInDays: 30 },
    });

    const ordersTable = this.table('OrdersTable', `${stage}-orders`, { name: 'orderId', type: dynamodb.AttributeType.STRING });
    const projectionTable = this.table('OrderProjectionTable', `${stage}-order-projection`, {
      name: 'orderId',
      type: dynamodb.AttributeType.STRING,
    });
    const auditTable = this.table(
      'OrderAuditTable',
      `${stage}-order-audit`,
      { name: 'orderId', type: dynamodb.AttributeType.STRING },
      { name: 'version', type: dynamodb.AttributeType.NUMBER },
    );

    const updateOrderFn = this.fn('UpdateOrderFunction', 'update-order', {
      ORDERS_TABLE_NAME: ordersTable.tableName,
      EVENT_BUS_ARN: eventBus.attrEventBusArn,
    });
    ordersTable.grantReadWriteData(updateOrderFn);
    updateOrderFn.addToRolePolicy(
      new iam.PolicyStatement({
        // The action is events:PutEvents, not eventsv2:PutEvents.
        actions: ['events:PutEvents'],
        resources: [eventBus.attrEventBusArn],
      }),
    );

    const projectOrderFn = this.fn('ProjectOrderFunction', 'project-order', {
      PROJECTION_TABLE_NAME: projectionTable.tableName,
    });
    projectionTable.grantReadWriteData(projectOrderFn);

    const auditOrderFn = this.fn('AuditOrderFunction', 'audit-order', {
      AUDIT_TABLE_NAME: auditTable.tableName,
    });
    auditTable.grantWriteData(auditOrderFn);

    const orderEvents = { source: ['order-service'] };

    // The projection only wants the latest state, and wants it in order per order.
    new LambdaSubscriber(this, 'ProjectionSubscriber', {
      name: `${stage}-order-projection`,
      eventBus,
      fn: projectOrderFn,
      type: 'FIFO',
      pattern: orderEvents,
    });

    // The audit trail stores every version, so it doesn't pay for ordering.
    new LambdaSubscriber(this, 'AuditSubscriber', {
      name: `${stage}-order-audit`,
      eventBus,
      fn: auditOrderFn,
      type: 'UNORDERED',
      pattern: orderEvents,
    });
  }

  private table(id: string, tableName: string, partitionKey: dynamodb.Attribute, sortKey?: dynamodb.Attribute) {
    return new dynamodb.TableV2(this, id, {
      tableName,
      partitionKey,
      sortKey,
      billing: dynamodb.Billing.onDemand(),
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
      removalPolicy: RemovalPolicy.DESTROY,
    });
  }

  private fn(id: string, handler: string, environment: Record<string, string>) {
    const props: NodejsFunctionProps = {
      entry: path.join(__dirname, '..', 'src', 'handlers', `${handler}.ts`),
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 256,
      timeout: Duration.seconds(30),
      environment,
      logGroup: new logs.LogGroup(this, `${id}Logs`, {
        retention: logs.RetentionDays.ONE_MONTH,
        removalPolicy: RemovalPolicy.DESTROY,
      }),
      bundling: {
        minify: true,
        sourceMap: true,
        // Bundle the AWS SDK too. By default NodejsFunction leaves @aws-sdk/* out and relies on
        // the runtime's copy, but the Lambda runtime doesn't ship @aws-sdk/client-eventbridgev2 yet.
        externalModules: [],
      },
    };
    return new NodejsFunction(this, id, props);
  }
}
