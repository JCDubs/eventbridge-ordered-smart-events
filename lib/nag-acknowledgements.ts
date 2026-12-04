// lib/nag-acknowledgements.ts
import { Stack, Validations } from 'aws-cdk-lib';

export const acknowledgeNagFindings = (stack: Stack) => {
  const validations = Validations.of(stack);
  validations.acknowledge({
    id: 'AwsSolutions-IAM4',
    reason: 'Lambda functions use the AWS managed basic execution role for CloudWatch Logs.',
  });
  validations.acknowledge({
    id: 'AwsSolutions-IAM5',
    reason: 'Wildcards come from CDK grant methods (table indexes and Lambda version ARNs).',
  });
  validations.acknowledge({
    id: 'AwsSolutions-L1',
    reason: 'Pinned to the Node.js 24 LTS runtime rather than the newest non-LTS release.',
  });
  validations.acknowledge({
    id: 'AwsSolutions-SQS3',
    reason: 'These queues are the dead-letter queues.',
  });
};
