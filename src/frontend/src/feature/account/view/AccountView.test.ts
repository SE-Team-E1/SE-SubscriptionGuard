import { afterEach, describe, expect, test } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import AccountView from '@/feature/account/view/AccountView.vue'
import type { User } from '@/domain/userModel'
import { useSessionStore } from '@/stores/session'

const OTTO: User = {
  id: 1,
  username: 'otto',
  email: 'otto@example.com',
  firstName: 'Otto',
  lastName: 'Normal',
}

function mountAccountView(user: User = OTTO) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const session = useSessionStore()
  session.setSession({ user, tokens: { access: 'access', refresh: 'refresh' } })
  const wrapper = mount(AccountView, {
    attachTo: document.body,
    global: { plugins: [pinia, createVuetify({ components, directives })] },
  })
  return { wrapper, session }
}

const fields = (wrapper: VueWrapper) =>
  Object.fromEntries(
    wrapper
      .findAll('.account-field')
      .map((field) => [field.find('dt').text(), field.find('dd').text()]),
  )

// The dialog is teleported to the body, outside of the wrapper.
const dialog = () => document.querySelector('.v-overlay--active .logout-dialog')

async function click(label: string) {
  const button = Array.from(document.querySelectorAll('button')).find(
    (candidate) => candidate.textContent?.trim() === label,
  )
  if (button === undefined) {
    throw new Error(`No button "${label}"`)
  }
  button.click()
  await flushPromises()
}

describe('AccountView', () => {
  let mounted: VueWrapper | undefined

  afterEach(() => {
    mounted?.unmount()
    mounted = undefined
    document.body.innerHTML = ''
  })

  test('shows the account information of the signed in user', () => {
    // Arrange & Act
    const { wrapper } = mountAccountView()
    mounted = wrapper

    // Assert
    expect(fields(wrapper)).toEqual({
      Vorname: 'Otto',
      Nachname: 'Normal',
      Benutzername: 'otto',
      'E-Mail': 'otto@example.com',
    })
  })

  test('marks empty information as not provided', () => {
    // Arrange & Act
    const { wrapper } = mountAccountView({ ...OTTO, firstName: '', lastName: ' ' })
    mounted = wrapper

    // Assert
    expect(fields(wrapper)).toMatchObject({
      Vorname: 'Nicht angegeben',
      Nachname: 'Nicht angegeben',
    })
  })

  test('asks for confirmation before logging out', async () => {
    // Arrange
    const { wrapper } = mountAccountView()
    mounted = wrapper
    const openBefore = dialog() !== null

    // Act
    await click('Abmelden')

    // Assert
    expect(openBefore).toBe(false)
    expect(dialog()?.textContent).toContain('Möchtest du dich wirklich abmelden?')
  })

  test.each(['Nein', 'Ja'])('closes the confirmation with %s', async (answer) => {
    // Arrange
    const { wrapper, session } = mountAccountView()
    mounted = wrapper
    await click('Abmelden')

    // Act
    await click(answer)

    // Assert
    expect(dialog()).toBeNull()
    // Logging out on "Ja" is not part of this story yet.
    expect(session.isAuthenticated).toBe(true)
  })
})
