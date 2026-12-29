import { describe, expect, test } from 'vitest'
import { Category, Provider, Subscription } from '@/domain/subscriptionModel'
import { Currency, RenewalPeriodUnitEnum } from '@/domain/domain'
import { mapSubscriptionEntityToDTO } from '@/repository/subscriptions/mapper/subscriptionMapper'
import {
  MockedCategoryRepository,
  MockedProviderRepository,
  MockedSubscriptionRepository,
} from '@/repository/subscriptions/mockedRepositories'
import type { ProviderRepository } from '@/repository/subscriptions/repositories'
import { GetSubscriptionService } from '@/feature/detail/services/getSubscriptionService'

function createSubscription(name: string) {
  return Subscription.create({
    name,
    provider: Provider.create(`${name} GmbH`),
    categories: [Category.create({ name: `${name} category`, icon: 'icon' })],
    price: { amount: 9.99, currency: Currency.EUR },
    renewal: { amount: 1, unit: RenewalPeriodUnitEnum.MONTHS },
    bookingDate: new Date(),
  })
}

function createService(
  subscriptions: Subscription[],
  { withProviders = true, withCategories = true } = {},
) {
  return new GetSubscriptionService(
    new MockedSubscriptionRepository(subscriptions.map(mapSubscriptionEntityToDTO)),
    new MockedCategoryRepository(
      withCategories
        ? subscriptions.flatMap((s) =>
            s.categories.map((c) => ({ id: c.id.value, name: c.name, icon: c.icon })),
          )
        : [],
    ),
    new MockedProviderRepository(
      withProviders
        ? subscriptions.map((s) => ({ id: s.provider.id.value, name: s.provider.name }))
        : [],
    ),
  )
}

describe('get subscription service', () => {
  test('returns the subscription with the requested id', async () => {
    const [first, second] = [createSubscription('First'), createSubscription('Second')]
    const result = await createService([first, second]).execute(second.id.value)
    expect(result).toStrictEqual({ status: 'found', subscription: second })
  })

  test('returns not-found for an unknown id', async () => {
    const service = createService([createSubscription('First')])
    await expect(service.execute(crypto.randomUUID())).resolves.toStrictEqual({
      status: 'not-found',
    })
  })

  test('returns incomplete when the provider is missing', async () => {
    const sub = createSubscription('First')
    const result = await createService([sub], { withProviders: false }).execute(sub.id.value)
    expect(result).toMatchObject({
      status: 'incomplete',
      issue: { subscriptionId: sub.id.value, reason: 'provider-missing' },
    })
  })

  test('returns incomplete when a category is missing', async () => {
    const sub = createSubscription('First')
    const result = await createService([sub], { withCategories: false }).execute(sub.id.value)
    expect(result).toMatchObject({
      status: 'incomplete',
      issue: { subscriptionId: sub.id.value, reason: 'category-missing' },
    })
  })

  test('reports provider-load-failed when the provider request fails', async () => {
    const sub = createSubscription('First')
    const failingProviders = {
      findAll: () => Promise.reject(new Error('offline')),
    } as unknown as ProviderRepository
    const service = new GetSubscriptionService(
      new MockedSubscriptionRepository([mapSubscriptionEntityToDTO(sub)]),
      new MockedCategoryRepository(),
      failingProviders,
    )
    await expect(service.execute(sub.id.value)).resolves.toMatchObject({
      status: 'incomplete',
      issue: { reason: 'provider-load-failed' },
    })
  })

  test('rejects when loading the subscription fails', async () => {
    const service = new GetSubscriptionService(
      { findById: () => Promise.reject(new Error('offline')) } as never,
      new MockedCategoryRepository(),
      new MockedProviderRepository(),
    )
    await expect(service.execute(crypto.randomUUID())).rejects.toThrow('offline')
  })
})
