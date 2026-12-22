import { afterEach, describe, expect, test } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import App from '@/App.vue'
import { routes } from '@/router'
import { withStubComponents } from '@/test/stubRoutes'

const PAGES_WITH_MENU = ['/list', '/add', '/overview', '/subscription/42']

async function mountAppAt(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: withStubComponents(routes),
  })
  await router.push(path)
  await router.isReady()
  const vuetify = createVuetify({ components, directives })
  const wrapper = mount(App, { global: { plugins: [router, vuetify] } })
  return { wrapper, router }
}

const openButton = (wrapper: VueWrapper) => wrapper.find('[aria-label="Menü öffnen"]')
const isMenuOpen = (wrapper: VueWrapper) =>
  wrapper.find('.side-menu').classes().includes('v-navigation-drawer--active')

async function openMenu(wrapper: VueWrapper) {
  await openButton(wrapper).trigger('click')
  await flushPromises()
}

describe('SideMenu', () => {
  let mounted: VueWrapper | undefined

  afterEach(() => {
    mounted?.unmount()
    mounted = undefined
  })

  test.each(PAGES_WITH_MENU)('opens on the right over the current page on %s', async (path) => {
    // Arrange
    const { wrapper, router } = await mountAppAt(path)
    mounted = wrapper
    const openBefore = isMenuOpen(wrapper)

    // Act
    await openMenu(wrapper)

    // Assert
    expect(openBefore).toBe(false)
    expect(isMenuOpen(wrapper)).toBe(true)
    expect(wrapper.find('.side-menu').classes()).toContain('v-navigation-drawer--right')
    expect(wrapper.find('.side-menu').classes()).toContain('v-navigation-drawer--temporary')
    expect(router.currentRoute.value.path).toBe(path)
  })

  test('shows the entries', async () => {
    // Arrange
    const { wrapper } = await mountAppAt('/list')
    mounted = wrapper

    // Act
    await openMenu(wrapper)

    // Assert
    const titles = wrapper.findAll('.side-menu .v-list-item-title').map((item) => item.text())
    expect(titles).toEqual(['Account', 'Settings', 'Privacy Dashboard'])
  })

  test('opens the account page and closes the menu', async () => {
    // Arrange
    const { wrapper, router } = await mountAppAt('/overview')
    mounted = wrapper
    await openMenu(wrapper)
    const account = wrapper
      .findAll('.side-menu .v-list-item')
      .find((item) => item.text() === 'Account')

    // Act
    await account?.trigger('click')
    await flushPromises()

    // Assert
    expect(router.currentRoute.value.name).toBe('account')
    expect(isMenuOpen(wrapper)).toBe(false)
  })

  test('returns from the account page with the back arrow in the header', async () => {
    // Arrange
    const { wrapper, router } = await mountAppAt('/overview')
    mounted = wrapper
    await router.push('/account')
    await flushPromises()

    // Act
    await wrapper.find('[aria-label="Zurück"]').trigger('click')
    await flushPromises()

    // Assert
    expect(router.currentRoute.value.path).toBe('/overview')
  })

  test('closes with the back arrow', async () => {
    // Arrange
    const { wrapper } = await mountAppAt('/overview')
    mounted = wrapper
    await openMenu(wrapper)

    // Act
    await wrapper.find('[aria-label="Menü schließen"]').trigger('click')
    await flushPromises()

    // Assert
    expect(isMenuOpen(wrapper)).toBe(false)
  })

  test('is not offered on the auth pages', async () => {
    // Arrange
    const authPaths = ['/login', '/register', '/forgot-password']

    // Act
    const observed = []
    for (const path of authPaths) {
      const { wrapper } = await mountAppAt(path)
      observed.push({
        button: openButton(wrapper).exists(),
        menu: wrapper.find('.side-menu').exists(),
      })
      wrapper.unmount()
    }

    // Assert
    for (const row of observed) {
      expect(row).toEqual({ button: false, menu: false })
    }
  })
})
