import { afterEach, describe, expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import ListView from '@/feature/list/view/ListView.vue'
import { Category, Provider, Subscription } from '@/domain/subscriptionModel'
import { Currency, RenewalPeriodUnitEnum } from '@/domain/domain'
import { mapSubscriptionEntityToDTO } from '@/repository/subscriptions/mapper/subscriptionMapper'
import {
  MockedCategoryRepository,
  MockedProviderRepository,
  MockedSubscriptionRepository,
} from '@/repository/subscriptions/mockedRepositories'
import { Stub } from '@/test/stubRoutes'

const COUNT_TEXT = /\d+ Abos?/

function createEntity(name: string, provider: Provider, category: Category): Subscription {
  return Subscription.create({
    name,
    provider,
    categories: [category],
    price: { amount: 9.99, currency: Currency.EUR },
    renewal: { amount: 1, unit: RenewalPeriodUnitEnum.MONTHS },
    bookingDate: new Date(),
  })
}

// Builds the repositories for a list with `amount` subscriptions. The provider of the
// subscriptions named in `withoutProvider` is left out of the provider repository.
function createRepositories(amount: number, withoutProvider: string[] = []) {
  const category = Category.create({ name: 'Streaming', icon: 'icon-streaming' })
  const entities = [...Array(amount).keys()].map((i) =>
    createEntity(`Subscription ${i}`, Provider.create(`Provider ${i}`), category),
  )
  const providers = entities
    .filter((entity) => !withoutProvider.includes(entity.name))
    .map((entity) => ({ id: entity.provider.id.value, name: entity.provider.name }))
  return {
    subscriptionRepository: new MockedSubscriptionRepository(
      entities.map(mapSubscriptionEntityToDTO),
    ),
    categoryRepository: new MockedCategoryRepository([
      { id: category.id.value, name: category.name, icon: category.icon },
    ]),
    providerRepository: new MockedProviderRepository(providers),
  }
}

async function mountListView(repositories: ReturnType<typeof createRepositories>) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/list', component: Stub },
      { path: '/add', component: Stub },
    ],
  })
  await router.push('/list')
  await router.isReady()

  const root = document.createElement('div')
  document.body.appendChild(root)
  return mount(ListView, {
    attachTo: root,
    global: {
      plugins: [router, createVuetify({ components, directives })],
      provide: { ...repositories },
    },
  })
}

describe('ListView subscription count', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    vi.restoreAllMocks()
  })

  test('shows the count of the endpoint, not the length of the list', async () => {
    // Arrange
    const repositories = createRepositories(3)
    vi.spyOn(repositories.subscriptionRepository, 'count').mockResolvedValue(5)

    // Act
    const wrapper = await mountListView(repositories)
    await flushPromises()

    // Assert
    expect(wrapper.text()).toContain('5 Abos')
    expect(wrapper.text()).toContain('Subscription 0')
  })

  test('shows 0 Abos in addition to the empty state', async () => {
    // Arrange
    const repositories = createRepositories(0)

    // Act
    const wrapper = await mountListView(repositories)
    await flushPromises()

    // Assert
    expect(wrapper.text()).toContain('0 Abos')
    expect(wrapper.text()).toContain('Your list is empty')
  })

  test('counts subscriptions that cannot be displayed and still shows the warning', async () => {
    // Arrange
    const repositories = createRepositories(4, ['Subscription 3'])
    vi.spyOn(repositories.subscriptionRepository, 'count').mockResolvedValue(4)

    // Act
    const wrapper = await mountListView(repositories)
    await flushPromises()

    // Assert
    expect(wrapper.text()).toContain('4 Abos')
    expect(wrapper.text()).toContain('Subscription 3: provider unavailable')
  })

  test('shows no count while the list is loading', async () => {
    // Arrange
    const repositories = createRepositories(3)
    vi.spyOn(repositories.subscriptionRepository, 'findAll').mockReturnValue(new Promise(() => {}))

    // Act
    const wrapper = await mountListView(repositories)
    await flushPromises()

    // Assert
    expect(wrapper.text()).toContain('Loading subscriptions')
    expect(wrapper.text()).not.toMatch(COUNT_TEXT)
    expect(wrapper.text()).not.toContain('Abo')
  })

  test('shows no count when the list fails to load', async () => {
    // Arrange
    const repositories = createRepositories(3)
    vi.spyOn(repositories.subscriptionRepository, 'findAll').mockRejectedValue(new Error('boom'))

    // Act
    const wrapper = await mountListView(repositories)
    await flushPromises()

    // Assert
    expect(wrapper.text()).toContain('Subscriptions couldn’t be loaded')
    expect(wrapper.text()).not.toMatch(COUNT_TEXT)
    expect(wrapper.text()).not.toContain('Abo')
  })

  test('shows the list but no count when only the count request fails', async () => {
    // Arrange
    const repositories = createRepositories(3)
    vi.spyOn(repositories.subscriptionRepository, 'count').mockRejectedValue(new Error('boom'))

    // Act
    const wrapper = await mountListView(repositories)
    await flushPromises()

    // Assert
    expect(wrapper.text()).toContain('Subscription 0')
    expect(wrapper.text()).not.toMatch(COUNT_TEXT)
    expect(wrapper.text()).not.toContain('Abo')
  })

  test.each([
    [0, '0 Abos'],
    [1, '1 Abo'],
    [2, '2 Abos'],
  ])('uses singular and plural for a count of %i', async (count, expected) => {
    // Arrange
    const repositories = createRepositories(1)
    vi.spyOn(repositories.subscriptionRepository, 'count').mockResolvedValue(count)

    // Act
    const wrapper = await mountListView(repositories)
    await flushPromises()

    // Assert
    expect(wrapper.text()).toContain(expected)
    expect(wrapper.text()).not.toContain('1 Abos')
  })
})
