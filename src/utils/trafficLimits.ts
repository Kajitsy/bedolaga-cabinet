import type { TFunction } from 'i18next';
import type { TrafficLimitBucket, TrafficLimitsSummary } from '@/types';
import { formatTraffic } from './formatTraffic';

export interface DisplayTrafficInput extends TrafficLimitsSummary {
  traffic_limit_gb: number;
  traffic_used_gb: number;
  traffic_used_percent?: number;
}

export interface RefreshedDisplayTraffic extends TrafficLimitsSummary {
  traffic_limit_gb?: number;
  traffic_used_gb: number;
  traffic_used_percent: number;
  is_unlimited: boolean;
}

export interface DisplayTraffic {
  isUnlimited: boolean;
  usedGb: number;
  limitGb: number;
  percent: number;
  hasCustomLimits: boolean;
  baseLimitGb: number;
  baseUsedGb: number;
  buckets: TrafficLimitBucket[];
}

function isFiniteBucket(bucket: TrafficLimitBucket): boolean {
  return !bucket.is_unlimited && bucket.traffic_limit_bytes > 0;
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.min(100, value);
}

/**
 * Computes effective display traffic across base and category buckets.
 * Never reports `isUnlimited = true` when at least one category has a finite limit.
 */
export function getDisplayTraffic(
  subscription: DisplayTrafficInput,
  refreshed?: RefreshedDisplayTraffic | null,
): DisplayTraffic {
  const baseLimitGb = refreshed?.traffic_limit_gb ?? subscription.traffic_limit_gb;
  const baseUsedGb = refreshed?.traffic_used_gb ?? subscription.traffic_used_gb;
  const hasRefreshedLimits = refreshed?.traffic_limits !== undefined;
  const buckets =
    (hasRefreshedLimits ? refreshed.traffic_limits : subscription.traffic_limits) ?? [];

  const finiteBuckets = buckets.filter(isFiniteBucket);
  const hasFiniteCategory = finiteBuckets.length > 0;
  const hasFiniteBase = baseLimitGb > 0;

  const effectiveLimitCandidate = hasRefreshedLimits
    ? refreshed.effective_traffic_limit_gb
    : refreshed?.effective_traffic_limit_gb !== undefined
      ? refreshed.effective_traffic_limit_gb
      : subscription.effective_traffic_limit_gb;
  const effectiveUsedCandidate = hasRefreshedLimits
    ? refreshed.effective_traffic_used_gb
    : refreshed?.effective_traffic_used_gb !== undefined
      ? refreshed.effective_traffic_used_gb
      : subscription.effective_traffic_used_gb;
  const effectivePercentCandidate = hasRefreshedLimits
    ? refreshed.effective_traffic_used_percent
    : refreshed?.effective_traffic_used_percent !== undefined
      ? refreshed.effective_traffic_used_percent
      : subscription.effective_traffic_used_percent;

  const hasCustomLimitsFlag = hasRefreshedLimits
    ? refreshed.has_custom_traffic_limits
    : refreshed?.has_custom_traffic_limits !== undefined
      ? refreshed.has_custom_traffic_limits
      : subscription.has_custom_traffic_limits;

  const hasCustomLimits = Boolean(hasCustomLimitsFlag || buckets.length > 0);

  if (!hasCustomLimits) {
    const isUnlimited = refreshed?.is_unlimited ?? baseLimitGb <= 0;
    const rawPercent =
      refreshed?.traffic_used_percent ??
      subscription.traffic_used_percent ??
      (baseLimitGb > 0 ? (baseUsedGb / baseLimitGb) * 100 : 0);

    return {
      isUnlimited,
      usedGb: baseUsedGb,
      limitGb: isUnlimited ? 0 : baseLimitGb,
      percent: isUnlimited ? 0 : clampPercent(rawPercent),
      hasCustomLimits: false,
      baseLimitGb,
      baseUsedGb,
      buckets: [],
    };
  }

  const hasPositiveEffectiveLimit =
    typeof effectiveLimitCandidate === 'number' &&
    Number.isFinite(effectiveLimitCandidate) &&
    effectiveLimitCandidate > 0;

  // Never treat the subscription as unlimited when base > 0 or any category is finite.
  const isUnlimited = !hasFiniteBase && !hasFiniteCategory && !hasPositiveEffectiveLimit;

  if (isUnlimited) {
    const computedAllUsedGb =
      baseUsedGb + buckets.reduce((sum, bucket) => sum + bucket.used_traffic_gb, 0);
    const usedGb =
      typeof effectiveUsedCandidate === 'number' && Number.isFinite(effectiveUsedCandidate)
        ? effectiveUsedCandidate
        : computedAllUsedGb;

    return {
      isUnlimited: true,
      usedGb,
      limitGb: 0,
      percent: 0,
      hasCustomLimits: true,
      baseLimitGb,
      baseUsedGb,
      buckets,
    };
  }

  const computedLimitGb =
    (hasFiniteBase ? baseLimitGb : 0) +
    finiteBuckets.reduce((sum, bucket) => sum + bucket.traffic_limit_gb, 0);
  const computedUsedGb =
    (hasFiniteBase ? baseUsedGb : 0) +
    finiteBuckets.reduce((sum, bucket) => sum + bucket.used_traffic_gb, 0);

  const limitGb = hasPositiveEffectiveLimit ? effectiveLimitCandidate : computedLimitGb;
  const usedGb =
    typeof effectiveUsedCandidate === 'number' && Number.isFinite(effectiveUsedCandidate)
      ? effectiveUsedCandidate
      : computedUsedGb;

  const rawPercent =
    typeof effectivePercentCandidate === 'number' && Number.isFinite(effectivePercentCandidate)
      ? effectivePercentCandidate
      : limitGb > 0
        ? (usedGb / limitGb) * 100
        : 0;

  return {
    isUnlimited: false,
    usedGb,
    limitGb,
    percent: clampPercent(rawPercent),
    hasCustomLimits: true,
    baseLimitGb,
    baseUsedGb,
    buckets,
  };
}

export function isCategoryLimited(bucket: TrafficLimitBucket): boolean {
  if (bucket.is_limited) return true;
  return (
    !bucket.is_unlimited &&
    bucket.traffic_limit_bytes > 0 &&
    bucket.used_traffic_bytes >= bucket.traffic_limit_bytes
  );
}

export function formatBucketLimit(bucket: TrafficLimitBucket, t: TFunction): string {
  const used = formatTraffic(bucket.used_traffic_gb);
  if (bucket.is_unlimited || bucket.traffic_limit_bytes <= 0) {
    return `${used} / ${t('subscription.unlimited', '∞')}`;
  }
  return `${used} / ${formatTraffic(bucket.traffic_limit_gb)}`;
}
