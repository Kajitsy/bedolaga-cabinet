import type { TFunction } from 'i18next';
import { expect, it } from 'vitest';
import { formatTariffCategoryLimit, getActiveTariffTrafficLimits } from './tariffTrafficLabel';

const mockT = ((key: string, opts?: string | { defaultValue?: string }) => {
  const dict: Record<string, string> = {
    'subscription.unlimited': 'Безлимит',
    'common.units.gb': 'ГБ',
    'subscription.trafficReset.MONTH': 'ежемесячно',
  };
  if (dict[key]) return dict[key];
  if (typeof opts === 'string') return opts;
  return opts?.defaultValue ?? key;
}) as unknown as TFunction;

it('getActiveTariffTrafficLimits returns items only when toggle is enabled', () => {
  const items = [
    {
      category_uuid: '11111111-1111-1111-1111-111111111111',
      category_name: 'RU Nodes',
      traffic_limit_gb: 50,
      traffic_limit_strategy: 'MONTH',
    },
  ];
  expect(
    getActiveTariffTrafficLimits({ traffic_limits_enabled: false, traffic_limits: items }),
  ).toEqual([]);
  expect(
    getActiveTariffTrafficLimits({ traffic_limits_enabled: true, traffic_limits: items }),
  ).toEqual(items);
});

it('formatTariffCategoryLimit formats category name, quota, and reset strategy', () => {
  expect(
    formatTariffCategoryLimit(
      {
        category_uuid: '11111111-1111-1111-1111-111111111111',
        category_name: 'RU Nodes',
        traffic_limit_gb: 50,
        traffic_limit_strategy: 'MONTH',
      },
      mockT,
    ),
  ).toBe('RU Nodes: 50 ГБ (ежемесячно)');

  expect(
    formatTariffCategoryLimit(
      {
        category_uuid: '22222222-2222-2222-2222-222222222222',
        category_name: 'EU',
        traffic_limit_gb: 0,
        traffic_limit_strategy: 'NO_RESET',
      },
      mockT,
    ),
  ).toBe('EU: ♾️ Безлимит');
});
