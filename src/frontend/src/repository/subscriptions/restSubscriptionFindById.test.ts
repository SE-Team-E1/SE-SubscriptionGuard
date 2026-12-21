import { afterEach, describe, expect, test, vi } from 'vitest'
import { Currency, RenewalPeriodUnitEnum } from '@/domain/domain'
import { RestSubscriptionRepository } from '@/repository/subscriptions/restRepositories'
import type { RestSubscriptionDTO } from '@/repository/subscriptions/dto/subscriptionDto'

const dto: RestSubscriptionDTO = {
  id: '6f9c1c1e-2b7a-4d3a-9d2e-0a1b2c3d4e5f',
  createdAt: new Date('2026-01-01T10:00:00Z').toISOString(),
  name: 'Netflix',
  price: { amount: 9.99, currency: Currency.EUR },
  categoriesId: [],
  providerId: '0b5e6a4c-7d1f-4e2a-8c3b-1a2b3c4d5e6f',
  bookingDate: new Date('2026-01-01T00:00:00Z').toISOString(),
  renewal: { amount: 1, unit: RenewalPeriodUnitEnum.MONTHS },
}

// With dev credentials configured the repository logs in first, so answer that call separately.
function stubFetch(subscriptionResponse: () => Response) {
  const fetchMock = vi.fn<(input: RequestInfo | URL) => Promise<Response>>(async (input) =>
    String(input).includes('/api/auth/login/')
      ? Response.json({ access: 'test-token' })
      : subscriptionResponse(),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const subscriptionCall = (fetchMock: ReturnType<typeof stubFetch>) =>
  fetchMock.mock.calls
    .map(([input]) => String(input))
    .find((url) => url.includes('/api/subscriptions/'))

afterEach(() => vi.unstubAllGlobals())

describe('RestSubscriptionRepository.findById', () => {
  test('requests the single subscription endpoint and returns the dto', async () => {
    const fetchMock = stubFetch(() => Response.json(dto))
    await expect(new RestSubscriptionRepository().findById(dto.id)).resolves.toEqual(dto)
    expect(subscriptionCall(fetchMock)).toContain(`/api/subscriptions/${dto.id}/`)
  })

  test('resolves undefined on 404 (unknown id or other user)', async () => {
    stubFetch(() => new Response(null, { status: 404 }))
    await expect(new RestSubscriptionRepository().findById(dto.id)).resolves.toBeUndefined()
  })

  test('rejects on server errors', async () => {
    stubFetch(() => new Response(null, { status: 500 }))
    await expect(new RestSubscriptionRepository().findById(dto.id)).rejects.toThrow(
      'Could not fetch subscription',
    )
  })

  test('rejects on network errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    await expect(new RestSubscriptionRepository().findById(dto.id)).rejects.toThrow(
      'Could not fetch subscription',
    )
  })
})
