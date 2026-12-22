export enum ThemeModeEnum {
  SYSTEM = 'system',
  LIGHT = 'light',
  DARK = 'dark',
}

// A new setting needs a field here, its default, its allowed values and a UI definition
// in feature/settings/settingDefinitions.ts.
export interface Settings {
  themeMode: ThemeModeEnum
}

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  themeMode: ThemeModeEnum.SYSTEM,
}

export const ALLOWED_SETTING_VALUES: { readonly [K in keyof Settings]: readonly Settings[K][] } = {
  themeMode: Object.values(ThemeModeEnum),
}
