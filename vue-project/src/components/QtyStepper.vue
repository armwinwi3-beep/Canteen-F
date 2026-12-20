<script setup lang="ts">
defineProps<{ qty: number; max?: number; disabled?: boolean; label: string }>()
const emit = defineEmits<{ change: [delta: number, button: HTMLElement] }>()
const press = (delta: number, event: MouseEvent) => emit('change', delta, event.currentTarget as HTMLElement)
</script>

<template>
  <!-- A single + that opens into − n + once the item is in the cart. -->
  <div :class="['stepper', { open: qty > 0 }]">
    <div class="stepper-pill">
      <button type="button" class="stepper-less" :disabled="disabled || qty === 0" :aria-label="`ลด ${label}`" @click="press(-1, $event)">−</button>
      <b :key="qty">{{ qty }}</b>
      <button type="button" class="stepper-more" :disabled="disabled || (max !== undefined && qty >= max)" :aria-label="`เพิ่ม ${label}`" @click="press(1, $event)">+</button>
    </div>
  </div>
</template>

<style scoped>
/* The full width is always reserved, so opening never moves the text beside it. */
.stepper { flex:none; width:124px; display:flex; justify-content:flex-end }
.stepper-pill { position:relative; width:44px; height:44px; border-radius:22px; background:#e5f2e8; overflow:hidden; transition:width .26s cubic-bezier(.3,1.35,.5,1) }
.open .stepper-pill { width:124px }
button { position:absolute; top:0; width:44px; height:44px; padding:0; border:0; border-radius:50%; background:transparent; color:#087d46; font-size:22px; line-height:1; cursor:pointer }
.stepper-more { right:0; background:#087d46; color:white }
.stepper-less { right:80px }
b { position:absolute; right:44px; width:36px; line-height:44px; text-align:center }
.stepper-less, b { opacity:0; visibility:hidden; transition:opacity .16s, visibility .16s, transform .16s }
.open .stepper-less, .open b { opacity:1; visibility:visible }
.open b { animation:bump .22s ease-out }
button:disabled { cursor:not-allowed }
.stepper-more:disabled { opacity:1; background:#cfd8cf; color:#59675f }
@keyframes bump { 0% { transform:scale(1.25,.75) } 55% { transform:scale(.92,1.12) } }
</style>
