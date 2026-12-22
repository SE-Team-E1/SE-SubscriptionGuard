<script setup lang="ts">
const isOpen = defineModel<boolean>({ required: true })

const emit = defineEmits<{ confirm: [] }>()

function confirm() {
  isOpen.value = false
  emit('confirm')
}
</script>

<template>
  <v-dialog v-model="isOpen" max-width="360">
    <v-card class="logout-dialog" rounded="lg" title="Abmelden">
      <v-card-text>Möchtest du dich wirklich abmelden?</v-card-text>
      <v-card-actions>
        <v-btn variant="text" @click="isOpen = false">Nein</v-btn>
        <v-btn variant="tonal" color="error" @click="confirm">Ja</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
