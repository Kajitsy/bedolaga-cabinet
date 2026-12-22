// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { PlatformProvider } from '@/platform/PlatformProvider';
import { afterEach, expect, it, vi } from 'vitest';

import ruLocale from '@/locales/ru.json';

function resolveRu(key: string): string | undefined {
  const value = key
    .split('.')
    .reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], ruLocale);
  return typeof value === 'string' ? value : undefined;
}

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) =>
      (resolveRu(key) ?? key).replace(/{{(\w+)}}/g, (_m, name) => String(options?.[name] ?? '')),
    i18n: { language: 'ru', changeLanguage: () => Promise.resolve() },
  }),
  Trans: ({ children }: { children?: unknown }) => children ?? null,
  initReactI18next: { type: '3rdParty', init: () => {} },
}));

const CAT_RU = '11111111-1111-1111-1111-111111111111';
const submitted: Record<string, unknown>[] = [];

vi.mock('@/api/tariffs', () => ({
  tariffsApi: {
    getAvailableServers: () => Promise.resolve([]),
    getAvailableExternalSquads: () => Promise.resolve([]),
    getAvailablePromoGroups: () => Promise.resolve([]),
    getAvailableTrafficLimitCategories: () =>
      Promise.resolve([
        {
          uuid: CAT_RU,
          name: 'RU Nodes',
          description: null,
          is_auto_assign_enabled: false,
          default_traffic_limit_gb: 50,
          default_traffic_limit_strategy: 'MONTH',
          nodes_count: 2,
        },
      ]),
    getTariff: () => Promise.resolve(null),
    createTariff: (payload: Record<string, unknown>) => {
      submitted.push(payload);
      return Promise.resolve({ id: 1 });
    },
    updateTariff: (_id: number, payload: Record<string, unknown>) => {
      submitted.push(payload);
      return Promise.resolve({ id: 1 });
    },
  },
}));

import AdminTariffCreate from './AdminTariffCreate';

afterEach(() => {
  submitted.length = 0;
  cleanup();
});

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <PlatformProvider>
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <AdminTariffCreate />
        </MemoryRouter>
      </QueryClientProvider>
    </PlatformProvider>,
  );
}

async function addPeriodAndName(name: string) {
  fireEvent.click(screen.getByText(resolveRu('admin.tariffs.periodTariff') as string));
  fireEvent.click(await screen.findByText(resolveRu('admin.tariffs.tabPeriods') as string));
  const daysLabel = screen.getByText(resolveRu('admin.tariffs.daysLabel') as string);
  fireEvent.change(daysLabel.parentElement?.querySelector('input') as HTMLInputElement, {
    target: { value: '30' },
  });
  const priceLabel = screen.getAllByText(resolveRu('admin.tariffs.priceLabel') as string)[0];
  fireEvent.change(priceLabel.parentElement?.querySelector('input') as HTMLInputElement, {
    target: { value: '399' },
  });
  fireEvent.click(screen.getByText(resolveRu('admin.tariffs.addButton') as string));
  await screen.findByText(`30 ${resolveRu('admin.tariffs.daysShort')}`);

  fireEvent.click(screen.getByText(resolveRu('admin.tariffs.tabBasic') as string));
  fireEvent.change(document.getElementById('tariff-name') as HTMLInputElement, {
    target: { value: name },
  });
}

it('по умолчанию тогл категорийных лимитов выключен и отправляет traffic_limits_enabled=false', async () => {
  renderPage();
  await addPeriodAndName('Базовый');

  const toggle = document.getElementById('tariff-traffic-limits-toggle') as HTMLButtonElement;
  expect(toggle.getAttribute('aria-checked')).toBe('false');

  fireEvent.click(screen.getByText(resolveRu('admin.tariffs.saveButton') as string));
  await waitFor(() => expect(submitted.length).toBe(1));
  expect(submitted[0].traffic_limits_enabled).toBe(false);
  expect(submitted[0].traffic_limits).toEqual([]);
});

it('включение тогла и добавление категории отправляет traffic_limits в запрос', async () => {
  renderPage();
  await addPeriodAndName('Категорийный');

  const toggle = document.getElementById('tariff-traffic-limits-toggle') as HTMLButtonElement;
  fireEvent.click(toggle);
  expect(toggle.getAttribute('aria-checked')).toBe('true');

  const select = (await screen.findByLabelText(
    resolveRu('admin.tariffs.trafficLimitsCategoryLabel') as string,
  )) as HTMLSelectElement;
  await waitFor(() => expect(select.options.length).toBeGreaterThan(1));

  fireEvent.change(select, { target: { value: CAT_RU } });
  // Default GB and strategy from category prefill
  const gbInput = document.getElementById('tariff-new-limit-gb') as HTMLInputElement;
  expect(gbInput.value).toBe('50');

  fireEvent.click(screen.getByText(resolveRu('admin.tariffs.addButton') as string));
  await screen.findByText('RU Nodes');

  fireEvent.click(screen.getByText(resolveRu('admin.tariffs.saveButton') as string));
  await waitFor(() => expect(submitted.length).toBe(1));
  expect(submitted[0].traffic_limits_enabled).toBe(true);
  expect(submitted[0].traffic_limits).toEqual([
    {
      category_uuid: CAT_RU,
      category_name: 'RU Nodes',
      traffic_limit_gb: 50,
      traffic_limit_strategy: 'MONTH',
    },
  ]);
});
