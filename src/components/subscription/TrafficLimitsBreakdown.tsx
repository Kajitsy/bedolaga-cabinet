import { useTranslation } from 'react-i18next';
import { RefreshIcon } from '@/components/icons';
import { useTheme } from '@/hooks/useTheme';
import { cn } from '@/lib/utils';
import type { TrafficLimitBucket } from '@/types';
import { formatTraffic } from '@/utils/formatTraffic';
import { getGlassColors } from '@/utils/glassTheme';
import { formatBucketLimit, isCategoryLimited } from '@/utils/trafficLimits';
import TrafficProgressBar from '../dashboard/TrafficProgressBar';

export interface ResetTrafficLimitTarget {
  category_uuid?: string | null;
  reset_all?: boolean;
}

export interface TrafficLimitsBreakdownProps {
  baseLimitGb: number;
  baseUsedGb: number;
  baseResetMode?: string | null;
  buckets: TrafficLimitBucket[];
  compact?: boolean;
  className?: string;
  onResetLimit?: (target: ResetTrafficLimitTarget) => void;
  resettingKey?: string | null;
}

const KNOWN_STRATEGIES = new Set(['DAY', 'WEEK', 'MONTH', 'MONTH_ROLLING', 'NO_RESET']);

function ResetButton({
  label,
  spinning,
  disabled,
  onClick,
}: {
  label: string;
  spinning: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-dark-700/60 bg-dark-800/60 px-2 py-0.5 text-[10px] font-medium text-dark-300 transition-colors hover:border-accent-500/40 hover:text-dark-100 disabled:cursor-not-allowed disabled:opacity-50"
    >
      <RefreshIcon className="h-2.5 w-2.5" spinning={spinning} />
      <span>{label}</span>
    </button>
  );
}

export default function TrafficLimitsBreakdown({
  baseLimitGb,
  baseUsedGb,
  baseResetMode,
  buckets,
  compact = false,
  className,
  onResetLimit,
  resettingKey,
}: TrafficLimitsBreakdownProps) {
  const { t } = useTranslation();
  const { isDark } = useTheme();
  const g = getGlassColors(isDark);

  if (buckets.length === 0) return null;

  const ns = 'subscription.trafficLimits';
  const baseUnlimited = baseLimitGb <= 0;
  const basePercent = baseUnlimited
    ? 0
    : Math.min(100, Math.max(0, (baseUsedGb / baseLimitGb) * 100));
  const baseLimited = !baseUnlimited && baseUsedGb >= baseLimitGb;
  const baseValueText = baseUnlimited
    ? `${formatTraffic(baseUsedGb)} / ${t('subscription.unlimited', '∞')}`
    : `${formatTraffic(baseUsedGb)} / ${formatTraffic(baseLimitGb)}`;
  const isBusy = resettingKey !== null && resettingKey !== undefined;

  const renderStrategy = (strategy: string | null | undefined) => {
    if (!strategy || !KNOWN_STRATEGIES.has(strategy)) return null;
    return (
      <span className="text-[10px] text-dark-400">
        {t(`${ns}.resetStrategy.${strategy}`, strategy)}
      </span>
    );
  };

  return (
    <div
      className={cn(
        'mt-3 rounded-2xl border p-3',
        compact ? 'space-y-2' : 'space-y-2.5',
        className,
      )}
      style={{
        background: g.innerBg,
        borderColor: g.innerBorder,
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wider text-dark-400">
          {t(`${ns}.title`)}
        </span>
        {onResetLimit && (
          <ResetButton
            label={t(`${ns}.resetAll`)}
            spinning={resettingKey === 'all'}
            disabled={isBusy}
            onClick={() => onResetLimit({ reset_all: true })}
          />
        )}
      </div>

      {/* Base bucket */}
      <div className="space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span className="truncate font-medium text-dark-200">{t(`${ns}.baseLabel`)}</span>
            {baseLimited && (
              <span className="inline-flex items-center rounded-full border border-warning-400/30 bg-warning-400/10 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-warning-400">
                {t(`${ns}.limitedBadge`)}
              </span>
            )}
            {renderStrategy(baseResetMode)}
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] tabular-nums text-dark-300">
              {baseValueText}
            </span>
            {onResetLimit && (
              <ResetButton
                label={t(`${ns}.resetBucket`)}
                spinning={resettingKey === 'base'}
                disabled={isBusy}
                onClick={() => onResetLimit({ category_uuid: null, reset_all: false })}
              />
            )}
          </div>
        </div>
        <TrafficProgressBar
          usedGb={baseUsedGb}
          limitGb={baseLimitGb}
          percent={basePercent}
          isUnlimited={baseUnlimited}
          isLimited={baseLimited}
          compact
        />
      </div>

      {/* Category buckets */}
      {buckets.map((bucket) => {
        const unlimited = bucket.is_unlimited || bucket.traffic_limit_bytes <= 0;
        const limited = isCategoryLimited(bucket);
        const percent = unlimited
          ? 0
          : Number.isFinite(bucket.traffic_used_percent)
            ? bucket.traffic_used_percent
            : bucket.traffic_limit_gb > 0
              ? (bucket.used_traffic_gb / bucket.traffic_limit_gb) * 100
              : 0;

        return (
          <div key={bucket.category_uuid} className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs">
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <span className="truncate font-medium text-dark-100">{bucket.category_name}</span>
                {limited && (
                  <span className="inline-flex items-center rounded-full border border-warning-400/30 bg-warning-400/10 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-warning-400">
                    {t(`${ns}.limitedBadge`)}
                  </span>
                )}
                {renderStrategy(bucket.traffic_limit_strategy)}
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] tabular-nums text-dark-300">
                  {formatBucketLimit(bucket, t)}
                </span>
                {onResetLimit && (
                  <ResetButton
                    label={t(`${ns}.resetBucket`)}
                    spinning={resettingKey === bucket.category_uuid}
                    disabled={isBusy}
                    onClick={() =>
                      onResetLimit({
                        category_uuid: bucket.category_uuid,
                        reset_all: false,
                      })
                    }
                  />
                )}
              </div>
            </div>
            <TrafficProgressBar
              usedGb={bucket.used_traffic_gb}
              limitGb={bucket.traffic_limit_gb}
              percent={percent}
              isUnlimited={unlimited}
              isLimited={limited}
              compact
            />
          </div>
        );
      })}
    </div>
  );
}
