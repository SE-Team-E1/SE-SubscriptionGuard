<script setup lang="ts">
import { settingDefinitions } from '@/feature/settings/settingDefinitions'
import { useSettingsStore } from '@/stores/settings'

const settings = useSettingsStore()
</script>

<template>
  <section class="settings-page" aria-label="Einstellungen">
    <v-alert
      v-if="settings.hasSaveError"
      type="warning"
      variant="tonal"
      role="alert"
      text="Die Einstellung gilt, konnte aber nicht auf diesem Gerät gespeichert werden."
    />

    <v-card
      v-for="definition in settingDefinitions"
      :key="definition.key"
      :prepend-icon="definition.icon"
      :title="definition.title"
      variant="outlined"
      rounded="lg"
    >
      <v-card-text>
        <v-btn-toggle
          :model-value="settings.values[definition.key]"
          :aria-label="definition.title"
          color="primary"
          variant="outlined"
          divided
          mandatory
          @update:model-value="settings.update(definition.key, $event)"
        >
          <v-btn v-for="option in definition.options" :key="option.value" :value="option.value">
            {{ option.title }}
          </v-btn>
        </v-btn-toggle>
      </v-card-text>
    </v-card>
  </section>
</template>

<style scoped>
.settings-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px var(--horizontal-screen-padding);
}
</style>
