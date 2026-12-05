import { DEFAULT_REGION, resolveRegion } from '../../lib/regions';

describe('resolveRegion', () => {
  it('prefers the region passed as context', () => {
    expect(resolveRegion('us-east-1', 'eu-central-1')).toBe('us-east-1');
  });

  it('falls back to the profile region, then to eu-west-1', () => {
    expect(resolveRegion(undefined, 'eu-central-1')).toBe('eu-central-1');
    expect(resolveRegion(undefined, undefined)).toBe(DEFAULT_REGION);
  });

  it('fails fast where the enhanced bus is not available', () => {
    expect(() => resolveRegion(undefined, 'eu-west-2')).toThrow(/isn't available in eu-west-2/);
  });
});
