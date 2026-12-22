import { beforeEach, describe, expect, test } from 'vitest'
import { DEFAULT_SETTINGS, ThemeModeEnum } from '@/domain/settingsModel'
import { LocalStorageSettingsRepository, SETTINGS_STORAGE_KEY } from './localStorageRepositories'

describe('LocalStorageSettingsRepository', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  test('loads what was saved', () => {
    // Arrange
    new LocalStorageSettingsRepository().save({ themeMode: ThemeModeEnum.DARK })

    // Act
    const settings = new LocalStorageSettingsRepository().load()

    // Assert
    expect(settings).toEqual({ themeMode: ThemeModeEnum.DARK })
  })

  test.each(['not json', 'null', '42', '{}', '{"themeMode":"pink"}'])(
    'falls back to the defaults for %s',
    (stored) => {
      // Arrange
      localStorage.setItem(SETTINGS_STORAGE_KEY, stored)

      // Act
      const settings = new LocalStorageSettingsRepository().load()

      // Assert
      expect(settings).toEqual(DEFAULT_SETTINGS)
    },
  )
})
