import type { TFunction } from 'i18next';
import type { Tariff, TariffTrafficLimit } from '../types';

/** The numeric API limit is language-independent; cached labels may use the profile language. */
export function tariffTrafficLabel(gb: number, t: TFunction): string {
  return gb === 0
    ? `♾️ ${t('subscription.unlimited', 'Безлимит')}`
    : `${gb} ${t('common.units.gb', 'ГБ')}`;
}

export function getActiveTariffTrafficLimits(
  tariff: Pick<Tariff, 'traffic_limits_enabled' | 'traffic_limits'>,
): TariffTrafficLimit[] {
  if (!tariff.traffic_limits_enabled || !tariff.traffic_limits?.length) return [];
  return tariff.traffic_limits;
}

export function formatTariffCategoryLimit(limit: TariffTrafficLimit, t: TFunction): string {
  const name = limit.category_name?.trim() || limit.category_uuid.slice(0, 8);
  const quota = tariffTrafficLabel(limit.traffic_limit_gb, t);
  if (limit.traffic_limit_strategy && limit.traffic_limit_strategy !== 'NO_RESET') {
    const reset = t(`subscription.trafficReset.${limit.traffic_limit_strategy}`, {
      defaultValue: '',
    });
    if (reset) return `${name}: ${quota} (${reset})`;
  }
  return `${name}: ${quota}`;
}
