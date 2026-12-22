// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PurchaseOptions, Subscription, TrafficLimitBucket } from '@/types';
import { TrafficTopupSheet } from './TrafficTopupSheet';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) =>
      options ? `${key}:${JSON.stringify(options)}` : key,
    i18n: { language: 'ru' },
  }),
  initReactI18next: { type: '3rdParty', init: () => {} },
}));
vi.mock('../../../hooks/useCurrency', () => ({
  useCurrency: () => ({ formatAmount: String, currencySymbol: '₽' }),
}));
vi.mock('../../../api/subscription', () => ({
  subscriptionApi: {
    getTrafficPackages: async () => [],
  },
}));

afterEach(cleanup);

const bucket: TrafficLimitBucket = {
  category_uuid: 'cat-1',
  category_name: 'RU',
  traffic_limit_bytes: 50 * 1024 ** 3,
  traffic_limit_gb: 50,
  used_traffic_bytes: 10 * 1024 ** 3,
  used_traffic_gb: 10,
  traffic_used_percent: 20,
  traffic_limit_strategy: 'MONTH',
  is_limited: false,
  is_unlimited: false,
};

const baseSubscription = (overrides: Partial<Subscription> = {}): Subscription =>
  ({
    id: 1,
    status: 'active',
    is_trial: false,
    start_date: '2026-01-01T00:00:00Z',
    end_date: '2027-01-01T00:00:00Z',
    days_left: 30,
    hours_left: 0,
    minutes_left: 0,
    time_left_display: '30d',
    traffic_limit_gb: 20,
    traffic_used_gb: 5.5,
    traffic_used_percent: 27.5,
    device_limit: 3,
    ...overrides,
  }) as Subscription;

function renderSheet(open: boolean, subscription: Subscription) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <TrafficTopupSheet
        open={open}
        onOpen={() => {}}
        onClose={() => {}}
        subscription={subscription}
        subscriptionId={subscription.id}
        selectedTrafficPackage={null}
        onSelectedTrafficPackageChange={() => {}}
        purchaseOptions={{ balance_kopeks: 50000 } as PurchaseOptions}
        isDark
      />
    </QueryClientProvider>,
  );
}

describe('TrafficTopupSheet base traffic labeling', () => {
  it('labels allowance and top-up warning as base traffic when has_custom_traffic_limits is true', () => {
    const sub = baseSubscription({
      has_custom_traffic_limits: true,
      traffic_limits: [bucket],
    });

    const { rerender } = renderSheet(false, sub);
    expect(
      screen.getByText(
        'subscription.additionalOptions.currentBaseTrafficLimit:{"limit":20,"used":"5.5"}',
      ),
    ).toBeTruthy();

    rerender(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <TrafficTopupSheet
          open
          onOpen={() => {}}
          onClose={() => {}}
          subscription={sub}
          subscriptionId={sub.id}
          selectedTrafficPackage={null}
          onSelectedTrafficPackageChange={() => {}}
          purchaseOptions={{ balance_kopeks: 50000 } as PurchaseOptions}
          isDark
        />
      </QueryClientProvider>,
    );

    expect(
      screen.getByText(
        'subscription.additionalOptions.currentBaseTrafficLimit:{"limit":20,"used":"5.5"}',
      ),
    ).toBeTruthy();
    expect(screen.getByText(/subscription\.additionalOptions\.baseTrafficWarning/)).toBeTruthy();
  });

  it('keeps standard traffic labels when subscription has no custom traffic limits', () => {
    const sub = baseSubscription({ has_custom_traffic_limits: false, traffic_limits: [] });
    const { rerender } = renderSheet(false, sub);
    expect(
      screen.getByText(
        'subscription.additionalOptions.currentTrafficLimit:{"limit":20,"used":"5.5"}',
      ),
    ).toBeTruthy();

    rerender(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <TrafficTopupSheet
          open
          onOpen={() => {}}
          onClose={() => {}}
          subscription={sub}
          subscriptionId={sub.id}
          selectedTrafficPackage={null}
          onSelectedTrafficPackageChange={() => {}}
          purchaseOptions={{ balance_kopeks: 50000 } as PurchaseOptions}
          isDark
        />
      </QueryClientProvider>,
    );

    expect(screen.getByText(/subscription\.additionalOptions\.trafficWarning/)).toBeTruthy();
    expect(screen.queryByText(/baseTrafficWarning/)).toBeNull();
  });
});
