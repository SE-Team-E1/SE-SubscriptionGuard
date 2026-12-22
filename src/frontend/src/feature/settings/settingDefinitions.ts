import { mdiThemeLightDark } from '@mdi/js'
import { ThemeModeEnum, type Settings } from '@/domain/settingsModel'

export type SettingDefinition = {
  [K in keyof Settings]: {
    key: K
    title: string
    icon: string
    options: { value: Settings[K]; title: string }[]
  }
}[keyof Settings]

// The settings page renders one entry per definition, in this order.
export const settingDefinitions: SettingDefinition[] = [
  {
    key: 'themeMode',
    title: 'Display-Modus',
    icon: mdiThemeLightDark,
    options: [
      { value: ThemeModeEnum.SYSTEM, title: 'System' },
      { value: ThemeModeEnum.LIGHT, title: 'Hell' },
      { value: ThemeModeEnum.DARK, title: 'Dunkel' },
    ],
  },
]
