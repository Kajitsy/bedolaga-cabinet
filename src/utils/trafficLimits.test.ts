import { describe, expect, it } from 'vitest';
import type { TFunction } from 'i18next';
import type { TrafficLimitBucket } from '@/types';
import { formatBucketLimit, getDisplayTraffic, isCategoryLimited } from './trafficLimits';

const GB = 1024 ** 3;

const bucket = (overrides: Partial<TrafficLimitBucket> = {}): TrafficLimitBucket => ({
  category_uuid: 'cat-1',
  category_name: 'RU',
  traffic_limit_bytes: 50 * GB,
  traffic_limit_gb: 50,
  used_traffic_bytes: 10 * GB,
  used_traffic_gb: 10,
  traffic_used_percent: 20,
  traffic_limit_strategy: 'MONTH',
  is_limited: false,
  is_unlimited: false,
  last_traffic_reset_at: null,
  ...overrides,
});

const mockT = ((key: string, fallback?: string) =>
  key === 'subscription.unlimited' ? 'Unlimited' : (fallback ?? key)) as unknown as TFunction;

describe('getDisplayTraffic', () => {
  it('handles legacy finite subscription', () => {
    const result = getDisplayTraffic({
      traffic_limit_gb: 100,
      traffic_used_gb: 25,
      traffic_used_percent: 25,
    });
    expect(result).toEqual({
      isUnlimited: false,
      usedGb: 25,
      limitGb: 100,
      percent: 25,
      hasCustomLimits: false,
      baseLimitGb: 100,
      baseUsedGb: 25,
      buckets: [],
    });
  });

  it('handles legacy unlimited subscription', () => {
    const result = getDisplayTraffic({
      traffic_limit_gb: 0,
      traffic_used_gb: 12,
      traffic_used_percent: 0,
    });
    expect(result.isUnlimited).toBe(true);
    expect(result.limitGb).toBe(0);
    expect(result.usedGb).toBe(12);
    expect(result.percent).toBe(0);
  });

  it('never returns isUnlimited when base = 0 and at least one finite category exists', () => {
    const finiteCat = bucket({
      category_uuid: 'cat-ru',
      category_name: 'RU',
      traffic_limit_bytes: 50 * GB,
      traffic_limit_gb: 50,
      used_traffic_bytes: 12 * GB,
      used_traffic_gb: 12,
      traffic_used_percent: 24,
    });
    const unlimitedCat = bucket({
      category_uuid: 'cat-free',
      category_name: 'Free',
      traffic_limit_bytes: 0,
      traffic_limit_gb: 0,
      used_traffic_bytes: 30 * GB,
      used_traffic_gb: 30,
      traffic_used_percent: 0,
      is_unlimited: true,
    });

    const result = getDisplayTraffic({
      traffic_limit_gb: 0,
      traffic_used_gb: 5,
      traffic_used_percent: 0,
      has_custom_traffic_limits: true,
      traffic_limits: [finiteCat, unlimitedCat],
    });

    expect(result.isUnlimited).toBe(false);
    expect(result.hasCustomLimits).toBe(true);
    expect(result.baseLimitGb).toBe(0);
    expect(result.baseUsedGb).toBe(5);
    expect(result.limitGb).toBe(50);
    expect(result.usedGb).toBe(12);
    expect(result.percent).toBe(24);
  });

  it('prefers effective_traffic_* fields from backend and refreshed payload', () => {
    const cat = bucket({ traffic_limit_gb: 50, used_traffic_gb: 10 });
    const refreshedCat = bucket({
      traffic_limit_gb: 50,
      used_traffic_gb: 40,
      traffic_used_percent: 80,
    });

    const result = getDisplayTraffic(
      {
        traffic_limit_gb: 20,
        traffic_used_gb: 5,
        traffic_used_percent: 25,
        has_custom_traffic_limits: true,
        traffic_limits: [cat],
        effective_traffic_limit_gb: 70,
        effective_traffic_used_gb: 15,
        effective_traffic_used_percent: 21.4,
      },
      {
        traffic_limit_gb: 20,
        traffic_used_gb: 8,
        traffic_used_percent: 40,
        is_unlimited: false,
        has_custom_traffic_limits: true,
        traffic_limits: [refreshedCat],
        effective_traffic_limit_gb: 70,
        effective_traffic_used_gb: 48,
        effective_traffic_used_percent: 68.6,
      },
    );

    expect(result.isUnlimited).toBe(false);
    expect(result.limitGb).toBe(70);
    expect(result.usedGb).toBe(48);
    expect(result.percent).toBe(68.6);
    expect(result.baseUsedGb).toBe(8);
    expect(result.buckets).toEqual([refreshedCat]);
  });

  it('returns isUnlimited = true only when base = 0 and all categories are unlimited', () => {
    const unlimitedCat = bucket({
      traffic_limit_bytes: 0,
      traffic_limit_gb: 0,
      used_traffic_bytes: 4 * GB,
      used_traffic_gb: 4,
      is_unlimited: true,
    });

    const result = getDisplayTraffic({
      traffic_limit_gb: 0,
      traffic_used_gb: 3,
      has_custom_traffic_limits: true,
      traffic_limits: [unlimitedCat],
    });

    expect(result.isUnlimited).toBe(true);
    expect(result.limitGb).toBe(0);
    expect(result.usedGb).toBe(7);
    expect(result.percent).toBe(0);
  });

  it('treats explicit empty refreshed.traffic_limits as authoritative without stale subscription fallback', () => {
    const staleCat = bucket({
      category_uuid: 'cat-stale',
      traffic_limit_gb: 50,
      used_traffic_gb: 10,
    });
    const result = getDisplayTraffic(
      {
        traffic_limit_gb: 20,
        traffic_used_gb: 5,
        traffic_used_percent: 25,
        has_custom_traffic_limits: true,
        traffic_limits: [staleCat],
        effective_traffic_limit_gb: 70,
        effective_traffic_used_gb: 15,
        effective_traffic_used_percent: 21.4,
      },
      {
        traffic_limit_gb: 20,
        traffic_used_gb: 8,
        traffic_used_percent: 40,
        is_unlimited: false,
        traffic_limits: [],
      },
    );

    expect(result).toEqual({
      isUnlimited: false,
      usedGb: 8,
      limitGb: 20,
      percent: 40,
      hasCustomLimits: false,
      baseLimitGb: 20,
      baseUsedGb: 8,
      buckets: [],
    });
  });

  it('does not fall back to stale subscription effective_traffic_* when refreshed provides traffic_limits', () => {
    const staleCat = bucket({
      category_uuid: 'cat-stale',
      traffic_limit_gb: 50,
      used_traffic_gb: 10,
    });
    const freshCat = bucket({
      category_uuid: 'cat-fresh',
      traffic_limit_gb: 30,
      traffic_limit_bytes: 30 * GB,
      used_traffic_gb: 6,
      used_traffic_bytes: 6 * GB,
      traffic_used_percent: 20,
    });
    const result = getDisplayTraffic(
      {
        traffic_limit_gb: 20,
        traffic_used_gb: 5,
        has_custom_traffic_limits: true,
        traffic_limits: [staleCat],
        effective_traffic_limit_gb: 70,
        effective_traffic_used_gb: 15,
        effective_traffic_used_percent: 21.4,
      },
      {
        traffic_limit_gb: 20,
        traffic_used_gb: 4,
        traffic_used_percent: 20,
        is_unlimited: false,
        traffic_limits: [freshCat],
      },
    );

    expect(result.hasCustomLimits).toBe(true);
    expect(result.buckets).toEqual([freshCat]);
    expect(result.limitGb).toBe(50);
    expect(result.usedGb).toBe(10);
    expect(result.percent).toBe(20);
  });
});

describe('isCategoryLimited & formatBucketLimit', () => {
  it('detects limited state from flag or byte exhaustion', () => {
    expect(isCategoryLimited(bucket({ is_limited: true }))).toBe(true);
    expect(
      isCategoryLimited(
        bucket({ is_limited: false, traffic_limit_bytes: 10 * GB, used_traffic_bytes: 10 * GB }),
      ),
    ).toBe(true);
    expect(
      isCategoryLimited(
        bucket({
          is_unlimited: true,
          traffic_limit_bytes: 0,
          used_traffic_bytes: 100 * GB,
        }),
      ),
    ).toBe(false);
  });

  it('formats finite and unlimited bucket limits', () => {
    const finiteText = formatBucketLimit(
      bucket({ used_traffic_gb: 12, traffic_limit_gb: 50 }),
      mockT,
    );
    expect(finiteText).toContain('12');
    expect(finiteText).toContain('50');

    const unlimitedText = formatBucketLimit(
      bucket({
        is_unlimited: true,
        traffic_limit_bytes: 0,
        traffic_limit_gb: 0,
        used_traffic_gb: 3,
      }),
      mockT,
    );
    expect(unlimitedText).toContain('Unlimited');
  });
});
