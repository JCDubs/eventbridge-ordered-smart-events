# EventBridge Ordered Events vs Smart Events 🧠

Companion code for the JCDubs blog post **"I Said You Don't Need Ordered Events. Then EventBridge Added Ordering 🧠"** on [Medium](https://medium.com/@JCDubs). It follows on from [You Don't Need Ordered Events, You Need Smart Events](https://jcdubs.medium.com/you-dont-need-ordered-events-you-need-smart-events-f9eaf9be7186).

An AWS CDK v2 (TypeScript) app with an Order service publishing smart events to an [EventBridge enhanced custom event bus](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-custom-bus-what-is.html), and two subscribers that make different ordering choices.

## What's inside

```text
bin/app.ts                              # CDK app, with cdk-nag AwsSolutions checks
lib/order-events-stack.ts               # enhanced bus, tables, Lambdas, subscribers
lib/constructs/lambda-subscriber.ts     # small wrapper over the L1 CfnSubscriber
src/domain/order-event.ts               # the smart event: entityId, version, updatedAt
src/ports/                              # interfaces the application code depends on
src/adapters/                           # EventBridge v2 publisher, DynamoDB stores
src/app/                                # update, project and audit use cases
src/handlers/                           # thin Lambda handlers (composition roots)
scripts/check-deduplication.ts          # publishes one event twice to show DEDUPLICATED
test/                                   # Jest unit and infrastructure tests
```

- **Order service** (`UpdateOrderFunction`): saves the order with an optimistic-locked version increment (so `updatedAt` always rises with `version`), then publishes with `EventGroupId` set to the order ID and `DeduplicationId` set to `<orderId>-v<version>`.
- **Projection** (`ProjectOrderFunction`): a `FIFO` subscriber invoked with `REQUEST_RESPONSE`. It keeps the latest state per order and still guards on version.
- **Audit trail** (`AuditOrderFunction`): an `UNORDERED` subscriber. It stores every version once, keyed by order ID and version, so arrival order doesn't matter.

There are no L2 constructs for `AWS::EventsV2` in `aws-cdk-lib` yet (checked against 2.278.0), so the stack uses `CfnEventBus` and `CfnSubscriber`.

## Getting started

Requires Node.js 24 and AWS credentials. The enhanced bus is only in some regions (London `eu-west-2` isn't one of them yet; see the [launch announcement](https://aws.amazon.com/about-aws/whats-new/2026/09/eventbridge-relaunches-custom-event-buses/) and `lib/regions.ts`). The app deploys to `-c region=<region>` if you pass it, otherwise your AWS profile's region, otherwise `eu-west-1`, and stops at synth if that region doesn't support the bus.

```bash
npm ci
npm test            # unit + infrastructure tests, including cdk-nag
npm run synth       # synthesise the CloudFormation template
npx cdk bootstrap aws://<account-id>/eu-west-1   # once per account and region
npx cdk deploy -c stage=dev -c region=eu-west-1
```

## Try it out

Find the function names and log groups. Each function logs to its own log group, named `<stack>-<Function>Logs…` rather than `/aws/lambda/<function>`:

```bash
aws cloudformation describe-stack-resources --stack-name dev-order-events \
  --query 'StackResources[?ResourceType==`AWS::Lambda::Function` || ResourceType==`AWS::Logs::LogGroup`].[LogicalResourceId,PhysicalResourceId]' \
  --output table
```

Publish a few order changes. The status can be `CREATED`, `PAID`, `SHIPPED` or `CANCELLED`, and each call bumps the order's version:

```bash
aws lambda invoke --function-name <UpdateOrderFunction name> \
  --cli-binary-format raw-in-base64-out \
  --payload '{"orderId":"order-123","customerId":"customer-42","status":"CREATED","total":49.99,"currency":"GBP"}' \
  /dev/stdout
```

Then check the `<stage>-order-projection` and `<stage>-order-audit` tables, and the logs:

- `UpdateOrderFunction` logs each publish with its `deduplicationId` and `publishOutcome` (`PUBLISHED` or `DEDUPLICATED`).
- `ProjectOrderFunction` and `AuditOrderFunction` log every event they handle, in the order they handled it, as `applied` or `skipped`. A redriven old version shows up as `skipped` in the projection.

```bash
aws logs tail <ProjectOrderFunction log group> --since 10m
```

Every Order service call makes a new version, so it never publishes a duplicate. To watch deduplication happen, publish the same version twice with the script below. The AWS CLI has no command for the enhanced bus's `PutEvents` yet, so it uses the same publisher as the Order service. The second call should print `DEDUPLICATED`:

```bash
npx ts-node scripts/check-deduplication.ts <event bus ARN> order-456
```

## Things to know

- **Concurrent producers:** two updates to one order can save as v2 and v3 but publish as v3 then v2. FIFO delivers them in publish order, so the projection's version check is what keeps it on v3.
- **Dual write:** the Order service writes to DynamoDB and then publishes. If the publish fails, the two disagree. That's a separate problem (outbox or CDC) and out of scope here.
- **Subscriber payload:** with the default `RAW` transformer, a Lambda subscriber receives a batch of EventBridge envelopes. `src/adapters/subscriber-payload.ts` also accepts the `WITH_METADATA` shape.
- **Dead-letter queues:** the FIFO subscriber uses a FIFO queue, as EventBridge requires, with each record's message group set from the event group. The UNORDERED subscriber uses a standard queue. Anything you redrive still arrives late, after newer versions, so the version check matters.
- **Cost:** you pay for the bus, Lambda and DynamoDB on demand. Run `npx cdk destroy -c stage=dev -c region=eu-west-1` when you're done.

## Licence

MIT
