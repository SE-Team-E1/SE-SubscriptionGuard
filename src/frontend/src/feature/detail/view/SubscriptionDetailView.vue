<script setup lang="ts">
import { computed } from 'vue'
import type { Subscription } from '@/domain/subscriptionModel'
import {
  formatGermanDate,
  formatGermanDateAtUTC,
  formatPrice,
  formatRenewal,
} from '@/feature/detail/format'
import {
  mdiAccountOutline,
  mdiCalendarOutline,
  mdiClockOutline,
  mdiCashMultiple,
  mdiTagMultipleOutline,
  mdiTagOutline,
  mdiCalendarPlus,
} from '@mdi/js'

const props = defineProps<{
  subscription?: Subscription
}>()

const NOT_SPECIFIED = 'nicht angegeben'

const name = computed(() => props.subscription?.name?.trim() || '')
const providerName = computed(() => props.subscription?.provider?.name?.trim() || '')
</script>

<template>
  <!-- The app bar title comes from the route meta (pageTitle) and is rendered in App.vue.
       It stays fixed: the bar has a fixed height, long subscription names would overflow it. -->
  <div class="screen">
    <p v-if="!subscription" class="opacity-70">Kein Abonnement ausgewählt.</p>

    <dl v-else class="d-flex flex-column ga-3 ma-0">
      <v-card variant="outlined" rounded="lg" class="pa-3">
        <dt class="d-flex align-center ga-2 text-body-2 opacity-70">
          <v-icon :icon="mdiTagOutline" size="small" />Name
        </dt>
        <dd class="text-h6 text-break" :class="{ 'text-medium-emphasis font-italic': !name }">
          {{ name || NOT_SPECIFIED }}
        </dd>
      </v-card>

      <v-card variant="outlined" rounded="lg" class="pa-3">
        <dt class="d-flex align-center ga-2 text-body-2 opacity-70">
          <v-icon :icon="mdiCashMultiple" size="small" />Kosten
        </dt>
        <dd class="text-h6">{{ formatPrice(subscription.price) }}</dd>
      </v-card>

      <v-card variant="outlined" rounded="lg" class="pa-3">
        <dt class="d-flex align-center ga-2 text-body-2 opacity-70">
          <v-icon :icon="mdiCalendarOutline" size="small" />Datum
        </dt>
        <dd class="text-h6">{{ formatGermanDateAtUTC(subscription.bookingDate) }}</dd>
      </v-card>

      <v-card variant="outlined" rounded="lg" class="pa-3">
        <dt class="d-flex align-center ga-2 text-body-2 opacity-70">
          <v-icon :icon="mdiAccountOutline" size="small" />Vertragspartner
        </dt>
        <dd
          class="text-h6 text-break"
          :class="{ 'text-medium-emphasis font-italic': !providerName }"
        >
          {{ providerName || NOT_SPECIFIED }}
        </dd>
      </v-card>

      <v-card variant="outlined" rounded="lg" class="pa-3">
        <dt class="d-flex align-center ga-2 text-body-2 opacity-70">
          <v-icon :icon="mdiClockOutline" size="small" />Intervall
        </dt>
        <dd class="text-h6">{{ formatRenewal(subscription.renewal) }}</dd>
      </v-card>

      <v-card variant="outlined" rounded="lg" class="pa-3">
        <dt class="d-flex align-center ga-2 text-body-2 opacity-70">
          <v-icon :icon="mdiTagMultipleOutline" size="small" />Kategorien
        </dt>
        <dd v-if="subscription.categories.length" class="d-flex flex-wrap ga-2">
          <v-chip v-for="category in subscription.categories" :key="category.id.value">
            <v-icon v-if="category.icon" :icon="category.icon" size="x-small" start />
            {{ category.name }}
          </v-chip>
        </dd>
        <dd v-else class="text-h6 text-medium-emphasis font-italic">{{ NOT_SPECIFIED }}</dd>
      </v-card>

      <v-card variant="outlined" rounded="lg" class="pa-3">
        <dt class="d-flex align-center ga-2 text-body-2 opacity-70">
          <v-icon :icon="mdiCalendarPlus" size="small" />Erstellt am
        </dt>
        <dd class="text-h6">{{ formatGermanDate(subscription.createdAt) }}</dd>
      </v-card>
    </dl>
  </div>
</template>

<style scoped>
.screen {
  padding: 8px var(--horizontal-screen-padding) 88px;
}
</style>
