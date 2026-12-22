<script setup lang="ts">
import { computed, ref } from 'vue'
import { mdiAccountCircleOutline, mdiEmailOutline, mdiLogout } from '@mdi/js'
import LogoutDialog from '@/feature/account/components/LogoutDialog.vue'
import { useSessionStore } from '@/stores/session'

const session = useSessionStore()

const orPlaceholder = (value: string | undefined) => value?.trim() || 'Nicht angegeben'

const nameFields = computed(() => [
  { label: 'Vorname', value: orPlaceholder(session.user?.firstName) },
  { label: 'Nachname', value: orPlaceholder(session.user?.lastName) },
])

const contactFields = computed(() => [
  { label: 'Benutzername', value: orPlaceholder(session.user?.username) },
  { label: 'E-Mail', value: orPlaceholder(session.user?.email) },
])

const isLogoutDialogOpen = ref(false)
</script>

<template>
  <section class="account-page" aria-label="Accountinformationen">
    <v-card variant="outlined" rounded="lg">
      <v-card-text class="d-flex align-center ga-4">
        <v-icon :icon="mdiAccountCircleOutline" size="96" />
        <dl class="account-fields">
          <div v-for="field in nameFields" :key="field.label" class="account-field">
            <dt>{{ field.label }}</dt>
            <dd>{{ field.value }}</dd>
          </div>
        </dl>
      </v-card-text>
    </v-card>

    <v-card variant="outlined" rounded="lg">
      <v-card-text>
        <h2 class="d-flex align-center ga-2 mb-2 text-h6">
          <v-icon :icon="mdiEmailOutline" size="small" />
          Kontakt
        </h2>
        <dl class="account-fields">
          <div v-for="field in contactFields" :key="field.label" class="account-field">
            <dt>{{ field.label }}</dt>
            <dd>{{ field.value }}</dd>
          </div>
        </dl>
      </v-card-text>
    </v-card>

    <v-btn
      block
      rounded="lg"
      variant="outlined"
      :prepend-icon="mdiLogout"
      @click="isLogoutDialogOpen = true"
    >
      Abmelden
    </v-btn>

    <!-- Logging out and redirecting on "Ja" (@confirm) is a separate issue. -->
    <LogoutDialog v-model="isLogoutDialogOpen" />
  </section>
</template>

<style scoped>
.account-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px var(--horizontal-screen-padding);
}

.account-fields {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.account-field dt {
  font-size: 0.75rem;
  opacity: 0.7;
}

.account-field dd {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 600;
  overflow-wrap: anywhere;
}
</style>
