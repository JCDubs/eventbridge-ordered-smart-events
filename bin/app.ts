#!/usr/bin/env node
// bin/app.ts
import { App, Validations } from 'aws-cdk-lib';
import { AwsSolutionsChecks } from 'cdk-nag';
import { acknowledgeNagFindings } from '../lib/nag-acknowledgements';
import { OrderEventsStack } from '../lib/order-events-stack';

const app = new App();
const stage = app.node.tryGetContext('stage') ?? 'dev';

const stack = new OrderEventsStack(app, `${stage}-order-events`, {
  stage,
  env: { region: process.env.CDK_DEFAULT_REGION ?? 'eu-west-2' },
});

acknowledgeNagFindings(stack);
Validations.of(app).addPlugins(new AwsSolutionsChecks(app));
