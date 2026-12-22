import type { Settings } from '@/domain/settingsModel'

export interface SettingsRepository {
  load(): Settings
  save(settings: Settings): void
}
