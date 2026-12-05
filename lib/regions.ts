// lib/regions.ts
/**
 * Regions where the enhanced Custom event bus (AWS::EventsV2) launched.
 * See https://aws.amazon.com/about-aws/whats-new/2026/09/eventbridge-relaunches-custom-event-buses/
 * London (eu-west-2) isn't one of them, so a deploy there fails with AccessDenied on the bus.
 */
export const ENHANCED_BUS_REGIONS = [
  'us-east-1',
  'us-east-2',
  'us-west-2',
  'eu-west-1',
  'eu-central-1',
  'eu-north-1',
  'eu-south-2',
  'ap-northeast-1',
  'ap-southeast-1',
  'ap-southeast-2',
  'ap-southeast-5',
  'ap-southeast-7',
  'ap-south-1',
  'ap-east-1',
] as const;

export const DEFAULT_REGION = 'eu-west-1';

/**
 * Picks the deploy region: `-c region=<region>` first, then your AWS profile's region,
 * then eu-west-1. Fails at synth time, rather than halfway through a deploy, if the
 * enhanced bus isn't available there.
 */
export const resolveRegion = (contextRegion?: string, profileRegion?: string): string => {
  const region = contextRegion ?? profileRegion ?? DEFAULT_REGION;
  if (!(ENHANCED_BUS_REGIONS as readonly string[]).includes(region)) {
    throw new Error(
      `The enhanced EventBridge bus isn't available in ${region}. ` +
        `Deploy to a supported region instead, for example: npx cdk deploy -c stage=dev -c region=${DEFAULT_REGION}. ` +
        `Supported regions: ${ENHANCED_BUS_REGIONS.join(', ')}.`,
    );
  }
  return region;
};
