// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { UserPanelInfo, UserSubscriptionInfo } from '@/api/adminUsers';
import { renderWithProviders } from '../dpichecker/testUtils';
import { SubscriptionCard, type SubscriptionCardActions } from './SubscriptionCard';

vi.mock('react-i18next', async () => (await import('../dpichecker/testI18n')).i18nMock());
vi.mock('@/hooks/useTheme', () => ({ useTheme: () => ({ isDark: true }) }));

afterEach(cleanup);

const GB = 1024 ** 3;

const baseSub = (overrides: Partial<UserSubscriptionInfo> = {}): UserSubscriptionInfo => ({
  id: 1,
  status: 'active',
  is_trial: false,
  start_date: '2026-01-01T00:00:00Z',
  end_date: '2027-01-01T00:00:00Z',
  traffic_limit_gb: 20,
  traffic_used_gb: 4,
  device_limit: 3,
  tariff_id: 1,
  tariff_name: 'Pro',
  autopay_enabled: false,
  sbp_recurring_status: null,
  sbp_recurring_id: null,
  is_active: true,
  days_remaining: 30,
  purchased_traffic_gb: 0,
  traffic_purchases: [],
  ...overrides,
});

const basePanelInfo = (overrides: Partial<UserPanelInfo> = {}): UserPanelInfo => ({
  found: true,
  trojan_password: null,
  vless_uuid: null,
  ss_password: null,
  subscription_url: null,
  happ_link: null,
  used_traffic_bytes: 18 * GB,
  lifetime_used_traffic_bytes: 18 * GB,
  traffic_limit_bytes: 20 * GB,
  first_connected_at: null,
  online_at: null,
  last_connected_node_uuid: null,
  last_connected_node_name: null,
  ...overrides,
});

const noopActions = {} as SubscriptionCardActions;

describe('SubscriptionCard traffic display', () => {
  it('uses settled sub.traffic_used_gb for base row in managed mode instead of raw panelInfo bytes', () => {
    renderWithProviders(
      <SubscriptionCard
        sub={baseSub({
          traffic_accounting_mode: 'managed',
          traffic_limit_gb: 20,
          traffic_used_gb: 4,
          has_custom_traffic_limits: true,
          effective_traffic_limit_gb: 70,
          effective_traffic_used_gb: 14,
          effective_traffic_used_percent: 20,
          traffic_limits: [
            {
              category_uuid: 'cat-ru',
              category_name: 'RU',
              traffic_limit_bytes: 50 * GB,
              traffic_limit_gb: 50,
              used_traffic_bytes: 10 * GB,
              used_traffic_gb: 10,
              traffic_used_percent: 20,
              traffic_limit_strategy: 'MONTH',
              is_limited: false,
              is_unlimited: false,
            },
          ],
        })}
        tariffs={[]}
        currentTariff={null}
        panelInfo={basePanelInfo({ used_traffic_bytes: 18 * GB })}
        lastPayment={null}
        canManage={false}
        busy={false}
        openPanel={null}
        onOpenPanel={() => {}}
        actions={noopActions}
      />,
    );

    // Top summary shows settled effective usage (14 / 70), base row shows settled 4 (not raw 18)
    expect(screen.getByText(/14(\.0|,0)?\s*\/\s*70/)).toBeTruthy();
    expect(screen.getByText(/4[.,]0\s+\S+\s*\/\s*20[.,]0/)).toBeTruthy();
    expect(screen.queryByText(/18[.,]0\s+\S+\s*\/\s*20[.,]0/)).toBeNull();
  });

  it('uses panelInfo.used_traffic_bytes for legacy subscriptions without custom traffic limits', () => {
    renderWithProviders(
      <SubscriptionCard
        sub={baseSub({
          traffic_accounting_mode: 'legacy',
          traffic_limit_gb: 20,
          traffic_used_gb: 4,
        })}
        tariffs={[]}
        currentTariff={null}
        panelInfo={basePanelInfo({ used_traffic_bytes: 18 * GB })}
        lastPayment={null}
        canManage={false}
        busy={false}
        openPanel={null}
        onOpenPanel={() => {}}
        actions={noopActions}
      />,
    );

    expect(screen.getByText(/18(\.0|,0)?\s*\/\s*20/)).toBeTruthy();
  });
});
