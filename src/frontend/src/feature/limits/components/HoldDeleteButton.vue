<script setup lang="ts">
import { mdiDeleteOutline } from "@mdi/js";
import HoldButton from "./HoldButton.vue";

defineProps<{ disabled?: boolean }>();
defineEmits<{ confirm: [] }>();
</script>

<template>
  <HoldButton
    :icon="mdiDeleteOutline"
    fill="#c62828"
    :hold-ms="4000"
    label="Limit löschen. Zum Löschen 4 Sekunden gedrückt halten."
    :disabled="disabled"
    @confirm="$emit('confirm')"
  />
</template>
