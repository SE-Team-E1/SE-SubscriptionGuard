import { inject, ref } from 'vue'
import { defineStore } from 'pinia'
import type { Settings } from '@/domain/settingsModel'
import type { SettingsRepository } from '@/repository/settings/repositories'

// Device-local app settings, independent of the session.
export const useSettingsStore = defineStore('settings', () => {
  const repository = inject<SettingsRepository>('settingsRepository')
  if (!repository) {
    throw new Error('settingsRepository is not provided')
  }

  const values = ref<Settings>(repository.load())
  const hasSaveError = ref(false)

  // The new value applies immediately, even if it cannot be persisted.
  function update<K extends keyof Settings>(key: K, value: Settings[K]): void {
    values.value = { ...values.value, [key]: value }
    try {
      repository!.save(values.value)
      hasSaveError.value = false
    } catch {
      hasSaveError.value = true
    }
  }

  return {
    values,
    hasSaveError,
    update,
  }
})
