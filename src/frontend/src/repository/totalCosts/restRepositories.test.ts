import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { RestTotalCostRepository } from './restRepositories'

const ACCESS_TOKEN = 'ACCESS-TOKEN-1'

const fetchMock = vi.fn<typeof fetch>()

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function requestOf(index: number): { url: string; headers: Headers } {
  const call = fetchMock.mock.calls[index]
  if (call === undefined) {
    throw new Error(`Expected fetch call ${index}`)
  }
  return { url: String(call[0]), headers: new Headers(call[1]?.headers) }
}

describe('RestTotalCostRepository', () => {
  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  test('sends the bearer token and returns validated totals', async () => {
    // Arrange
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        jsonResponse(200, {
          totals: {
            EUR: { monthly: '20.00', yearly: '240.00' },
            USD: { monthly: '12.50', yearly: '150.00' },
          },
        }),
      ),
    )
    const repo = new RestTotalCostRepository(() => ACCESS_TOKEN)

    // Act
    const result = await repo.getTotalCosts()

    // Assert
    expect(result).toEqual({
      totals: {
        EUR: { monthly: '20.00', yearly: '240.00' },
        USD: { monthly: '12.50', yearly: '150.00' },
      },
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(requestOf(0).url).toBe('/api/subscriptions/total-costs/')
    expect(requestOf(0).headers.get('Authorization')).toBe(`Bearer ${ACCESS_TOKEN}`)
  })

  test('omits the authorization header when no token is available', async () => {
    // Arrange
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(200, { totals: {} })))
    const repo = new RestTotalCostRepository(() => undefined)

    // Act
    const result = await repo.getTotalCosts()

    // Assert
    expect(result).toEqual({ totals: {} })
    expect(requestOf(0).headers.get('Authorization')).toBeNull()
  })

  test('fails with a cause on HTTP error responses', async () => {
    // Arrange
    fetchMock.mockImplementation(() =>
      Promise.resolve(jsonResponse(401, { detail: 'Unauthorized' })),
    )
    const repo = new RestTotalCostRepository(() => ACCESS_TOKEN)

    // Act
    const error: unknown = await repo.getTotalCosts().catch((e: unknown) => e)

    // Assert
    expect(error).toBeInstanceOf(Error)
    expect((error as Error).message).toBe('Could not fetch total costs')
    expect((error as Error).cause).toBeInstanceOf(Error)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  test('fails with a cause when the payload shape is invalid', async () => {
    // Arrange
    fetchMock.mockImplementation(() =>
      Promise.resolve(jsonResponse(200, { totals: { EUR: { monthly: '20.00' } } })),
    )
    const repo = new RestTotalCostRepository(() => ACCESS_TOKEN)

    // Act
    const error: unknown = await repo.getTotalCosts().catch((e: unknown) => e)

    // Assert
    expect(error).toBeInstanceOf(Error)
    expect((error as Error).message).toBe('Could not fetch total costs')
    expect((error as Error).cause).toBeInstanceOf(Error)
  })
})
