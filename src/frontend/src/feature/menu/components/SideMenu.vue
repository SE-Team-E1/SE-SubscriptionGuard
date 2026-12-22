<script setup lang="ts">
import {
  mdiAccountCircleOutline,
  mdiArrowLeft,
  mdiCogOutline,
  mdiShieldOutline,
  mdiTrayArrowDown,
  mdiTrayArrowUp,
} from '@mdi/js'

const isOpen = defineModel<boolean>({ required: true })

const entries = [
  { title: 'Account', icon: mdiAccountCircleOutline, ref: ''},
  { title: 'Einstellungen', icon: mdiCogOutline, ref: '/settings'},
  { title: 'Privacy Dashboard', icon: mdiShieldOutline, ref: ''},
]
</script>

<template>
  <v-navigation-drawer
    v-model="isOpen"
    class="side-menu"
    location="right"
    temporary
    :order="-1"
    :width="280"
    aria-label="Seiten-Menü"
  >
    <v-btn
      class="ma-2"
      variant="text"
      :icon="mdiArrowLeft"
      aria-label="Menü schließen"
      @click="isOpen = false"
    />

    <v-list class="d-flex flex-column ga-2 px-2">
      <v-list-item
        v-for="entry in entries"
        :key="entry.title"
        :title="entry.title"
        :prepend-icon="entry.icon"
        :to="entry.ref || undefined"
        variant="tonal"
        rounded="lg"
        link
      />
    </v-list>
  </v-navigation-drawer>
</template>
