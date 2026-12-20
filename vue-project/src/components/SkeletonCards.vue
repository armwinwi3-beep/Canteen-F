<script setup lang="ts">
withDefaults(defineProps<{ count?: number; label: string; tall?: boolean }>(), { count: 3 })
</script>

<template>
  <div class="skeletons" role="status">
    <span class="sr-only">{{ label }}</span>
    <div v-for="n in count" :key="n" :class="['skeleton-card', { tall }]" aria-hidden="true"><i class="skeleton-square" /><div><i /><i /></div></div>
  </div>
</template>

<style scoped>
/* Waits a moment before showing, so a fast answer does not flash placeholders. */
.skeletons { display:grid; gap:14px; animation:show .15s .12s backwards }
.skeleton-card { display:flex; align-items:center; gap:14px; min-height:90px; padding:18px; background:white; border:1px solid #dfe5da; border-radius:20px }
.skeleton-card.tall { min-height:170px; align-items:flex-start }
.skeleton-card > div { flex:1; display:grid; gap:10px }
i { display:block; height:14px; width:62%; border-radius:7px; background:#e8ede5; animation:pulse 1.2s ease-in-out infinite alternate }
i + i { width:36% }
.skeleton-square { flex:none; width:52px; height:52px; border-radius:15px }
@keyframes pulse { to { opacity:.45 } }
@keyframes show { from { opacity:0 } }
</style>
