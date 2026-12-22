import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import SettingsView from './SettingsView.vue'
import { installThemeSync } from '@/feature/settings/themeSync'
import {
  LocalStorageSettingsRepository,
  SETTINGS_STORAGE_KEY,
} from '@/repository/settings/localStorageRepositories'
import { useSettingsStore } from '@/stores/settings'

// Mounts the view with the real store, repository and theme sync, as main.ts wires them.
function mountSettings(repository = new LocalStorageSettingsRepository()) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const vuetify = createVuetify({ components, directives })
  const wrapper = mount(SettingsView, {
    global: { plugins: [pinia, vuetify], provide: { settingsRepository: repository } },
  })
  installThemeSync(useSettingsStore(pinia), vuetify.theme)
  return { wrapper, theme: vuetify.theme }
}

const button = (wrapper: VueWrapper, title: string) =>
  wrapper.findAll('button').find((candidate) => candidate.text() === title)!

const selected = (wrapper: VueWrapper) => wrapper.find('.v-btn--active').text()

async function select(wrapper: VueWrapper, title: string) {
  await button(wrapper, title).trigger('click')
  await flushPromises()
}

describe('SettingsView', () => {
  let mounted: VueWrapper | undefined

  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    mounted?.unmount()
    mounted = undefined
  })

  test('follows the system without a stored setting', () => {
    // Act
    const { wrapper, theme } = mountSettings()
    mounted = wrapper

    // Assert
    expect(selected(wrapper)).toBe('System')
    expect(theme.isSystem.value).toBe(true)
  })

  test.each([
    ['Dunkel', 'dark'],
    ['Hell', 'light'],
  ])('switches to %s and saves it locally', async (title, mode) => {
    // Arrange
    const { wrapper, theme } = mountSettings()
    mounted = wrapper

    // Act
    await select(wrapper, title)

    // Assert
    expect(selected(wrapper)).toBe(title)
    expect(theme.global.name.value).toBe(mode)
    expect(JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY)!)).toEqual({ themeMode: mode })
  })

  test('restores the stored mode', () => {
    // Arrange
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ themeMode: 'dark' }))

    // Act
    const { wrapper, theme } = mountSettings()
    mounted = wrapper

    // Assert
    expect(selected(wrapper)).toBe('Dunkel')
    expect(theme.global.name.value).toBe('dark')
  })

  test('applies the mode and warns when it cannot be saved', async () => {
    // Arrange
    const repository = new LocalStorageSettingsRepository(() => {
      throw new Error('storage blocked')
    })
    const { wrapper, theme } = mountSettings(repository)
    mounted = wrapper

    // Act
    await select(wrapper, 'Dunkel')

    // Assert
    expect(theme.global.name.value).toBe('dark')
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
  })
})
