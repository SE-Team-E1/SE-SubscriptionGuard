<script setup lang="ts">
import { watch } from 'vue'
import SubscriptionDetailView from '@/feature/detail/view/SubscriptionDetailView.vue'
import useSubscriptionDetail from '@/feature/detail/composables/useSubscriptionDetail'

const props = defineProps<{
  id: string
}>()

const { subscription, state, load } = useSubscriptionDetail()

// Reload when the route param changes while this page stays mounted.
watch(
  () => props.id,
  (id) => load(id),
  { immediate: true },
)
</script>

<template>
  <v-container v-if="state === 'loading'" class="text-center" role="status" aria-live="polite">
    <v-progress-circular indeterminate color="primary" aria-label="Abonnement wird geladen" />
    <p class="mt-3">Abonnement wird geladen…</p>
  </v-container>

  <v-alert
    v-else-if="state === 'not-found'"
    class="ma-3"
    type="info"
    variant="tonal"
    role="alert"
    text="Dieses Abonnement wurde nicht gefunden."
  >
    <template #append>
      <v-btn variant="tonal" to="/list">Zur Übersicht</v-btn>
    </template>
  </v-alert>

  <v-alert
    v-else-if="state === 'incomplete'"
    class="ma-3"
    type="warning"
    variant="tonal"
    role="alert"
    text="Das Abonnement kann nicht angezeigt werden, weil Vertragspartner- oder Kategoriedetails fehlen."
  >
    <template #append>
      <v-btn variant="tonal" @click="load(id)">Erneut versuchen</v-btn>
    </template>
  </v-alert>

  <v-alert
    v-else-if="state === 'error'"
    class="ma-3"
    type="error"
    variant="tonal"
    role="alert"
    text="Das Abonnement konnte nicht geladen werden. Prüfe deine Verbindung und versuche es erneut."
  >
    <template #append>
      <v-btn variant="tonal" @click="load(id)">Erneut versuchen</v-btn>
    </template>
  </v-alert>

  <SubscriptionDetailView v-else :subscription="subscription" />
</template>
