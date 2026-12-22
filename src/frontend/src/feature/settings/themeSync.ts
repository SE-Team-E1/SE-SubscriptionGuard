import { watch } from 'vue'
import type { ThemeInstance } from 'vuetify'
import type { useSettingsStore } from '@/stores/settings'

type SettingsStore = ReturnType<typeof useSettingsStore>

// Keeps the Vuetify theme in line with the display mode, starting with the stored one.
export function installThemeSync(settings: SettingsStore, theme: ThemeInstance): void {
  watch(
    () => settings.values.themeMode,
    (themeMode) => theme.change(themeMode),
    { immediate: true },
  )
}
