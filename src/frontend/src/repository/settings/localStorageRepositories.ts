import { ALLOWED_SETTING_VALUES, DEFAULT_SETTINGS, type Settings } from '@/domain/settingsModel'
import type { SettingsRepository } from './repositories'

export const SETTINGS_STORAGE_KEY = 'subscriptionguard.settings'

export class LocalStorageSettingsRepository implements SettingsRepository {
  // The storage is resolved on each access: merely reading window.localStorage can throw.
  constructor(private readonly getStorage: () => Storage = () => window.localStorage) {}

  // Never fails: every value that is missing or invalid falls back to its default.
  load(): Settings {
    const stored = this.readStored()
    const settings: Settings = { ...DEFAULT_SETTINGS }
    for (const key of Object.keys(ALLOWED_SETTING_VALUES) as (keyof Settings)[]) {
      const value = ALLOWED_SETTING_VALUES[key].find((allowed) => allowed === stored[key])
      if (value !== undefined) {
        settings[key] = value
      }
    }
    return settings
  }

  save(settings: Settings): void {
    try {
      this.getStorage().setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings))
    } catch (error) {
      throw new Error('Saving the settings failed', { cause: error })
    }
  }

  private readStored(): Partial<Record<keyof Settings, unknown>> {
    try {
      const parsed: unknown = JSON.parse(this.getStorage().getItem(SETTINGS_STORAGE_KEY) ?? '{}')
      return typeof parsed === 'object' && parsed !== null ? parsed : {}
    } catch {
      return {}
    }
  }
}
