<script setup lang="ts">
export type Period = 'day' | 'week' | 'month'
defineProps<{ period: Period; label: string }>()
const day = defineModel<string>('day', { required: true })
defineEmits<{ period: [value: Period]; move: [step: number]; change: [] }>()
const PERIODS: [Period, string][] = [['day', 'รายวัน'], ['week', 'รายสัปดาห์'], ['month', 'รายเดือน']]
</script>

<template>
  <div class="period-switch" role="group" aria-label="ช่วงเวลา"><button v-for="[value, text] in PERIODS" :key="value" type="button" :class="{ active: period === value }" :aria-pressed="period === value" @click="$emit('period', value)">{{ text }}</button></div>
  <div class="period-nav"><button type="button" class="secondary" aria-label="ช่วงก่อนหน้า" @click="$emit('move', -1)">‹</button><strong aria-live="polite">{{ label || 'กำลังโหลด…' }}</strong><button type="button" class="secondary" aria-label="ช่วงถัดไป" @click="$emit('move', 1)">›</button></div>
  <label>ไปยังวันที่<input v-model="day" type="date" @change="$emit('change')" /></label>
</template>
