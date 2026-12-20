<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { prefersReducedMotion } from '../motion'

defineProps<{ code: string; storeName: string; total: number }>()
const emit = defineEmits<{ close: [] }>()
const sheet = ref<HTMLElement | null>(null), action = ref<HTMLButtonElement | null>(null)
const y = ref(window.innerHeight)
const height = () => sheet.value?.offsetHeight || window.innerHeight
let frame = 0, velocity = 0 // px per ms
let dragging = false, grabY = 0, lastY = 0, lastTime = 0
let returnFocus: Element | null = null

// A spring keeps the finger's speed on release and can be caught again at any point.
function springTo(target: number, done?: () => void) {
  cancelAnimationFrame(frame)
  if (prefersReducedMotion()) { y.value = target; done?.(); return }
  let before = performance.now()
  const step = (now: number) => {
    let left = Math.min(now - before, 32)
    before = now
    for (; left > 0; left -= 4) {
      const dt = Math.min(left, 4)
      velocity += (-0.00032 * (y.value - target) - 0.031 * velocity) * dt
      y.value += velocity * dt
    }
    const arrived = target > 0 ? y.value >= target - 2 : Math.abs(y.value) < 0.5 && Math.abs(velocity) < 0.02
    if (arrived) { y.value = target; velocity = 0; done?.(); return }
    frame = requestAnimationFrame(step)
  }
  frame = requestAnimationFrame(step)
}
const dismiss = () => springTo(height() + 20, () => emit('close'))
const rubberBand = (distance: number) => distance >= 0 ? distance : -60 * (1 - 1 / (-distance / 110 + 1))
// The finger distance that gives this position, so catching a stretched sheet does not make it jump.
const fingerDistance = (position: number) => position >= 0 ? position : -110 * (1 / (1 - Math.min(-position, 55) / 60) - 1)

function grab(event: PointerEvent) {
  if ((event.target as HTMLElement).closest('button') || !event.isPrimary) return
  cancelAnimationFrame(frame)
  dragging = true; velocity = 0
  grabY = event.clientY - fingerDistance(y.value); lastY = event.clientY; lastTime = event.timeStamp
  sheet.value?.setPointerCapture(event.pointerId)
}
function drag(event: PointerEvent) {
  if (!dragging) return
  const elapsed = event.timeStamp - lastTime
  if (elapsed > 0) velocity = 0.6 * ((event.clientY - lastY) / elapsed) + 0.4 * velocity
  lastY = event.clientY; lastTime = event.timeStamp
  y.value = rubberBand(event.clientY - grabY)
}
function release(event: PointerEvent) {
  if (!dragging) return
  dragging = false
  if (event.timeStamp - lastTime > 80) velocity = 0 // the finger rested before lifting
  if (event.type !== 'pointercancel' && (velocity > 0.5 || (y.value > height() * 0.4 && velocity > -0.2))) dismiss()
  else springTo(0)
}
function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') dismiss()
  if (event.key === 'Tab') { event.preventDefault(); action.value?.focus() } // the only control in the dialog
}
onMounted(() => {
  returnFocus = document.activeElement
  y.value = height(); springTo(0)
  action.value?.focus({ preventScroll: true })
  window.addEventListener('keydown', onKey)
})
onUnmounted(() => {
  cancelAnimationFrame(frame); window.removeEventListener('keydown', onKey)
  if (returnFocus instanceof HTMLElement && returnFocus.isConnected) returnFocus.focus({ preventScroll: true })
})
</script>

<template>
  <div class="sheet-layer">
    <div class="sheet-backdrop" :style="{ opacity: Math.max(0, 1 - Math.max(0, y) / height()) }" @click="dismiss" />
    <section ref="sheet" class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" :style="{ transform: `translateY(${y}px)` }"
      @pointerdown="grab" @pointermove="drag" @pointerup="release" @pointercancel="release">
      <i class="sheet-handle" aria-hidden="true" />
      <svg class="sheet-check" viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="34" /><path d="M21 37.5 32 48l20-23" pathLength="1" /></svg>
      <h2 id="sheet-title">สั่งอาหารสำเร็จ</h2>
      <p>เลขออเดอร์ของคุณ</p>
      <strong>{{ code }}</strong>
      <p>{{ storeName }} · ฿{{ total.toFixed(0) }}</p>
      <button ref="action" class="primary" @click="dismiss">ดูสถานะออเดอร์</button>
    </section>
  </div>
</template>

<style scoped>
.sheet-layer { position:fixed; inset:0; z-index:20; overflow:hidden }
.sheet-backdrop { position:absolute; inset:0; background:#0d241ca6 }
.sheet { position:absolute; bottom:0; left:0; right:0; max-width:620px; margin:auto; padding:12px 24px calc(24px + env(safe-area-inset-bottom)); background:white; border-radius:28px 28px 0 0; text-align:center; touch-action:none; user-select:none; cursor:grab }
/* Fills the gap that opens below when the sheet is pulled up. */
.sheet::after { content:''; position:absolute; inset:calc(100% - 1px) 0 auto; height:80px; background:white }
.sheet-handle { display:block; width:42px; height:5px; margin:0 auto 22px; border-radius:3px; background:#cfd8cf }
.sheet-check { width:84px; height:84px; animation:pop .5s .15s cubic-bezier(.3,1.6,.5,1) backwards }
.sheet-check circle { fill:#087d46 }
.sheet-check path { fill:none; stroke:white; stroke-width:6; stroke-linecap:round; stroke-linejoin:round; stroke-dasharray:1; animation:draw .3s .45s ease-out backwards }
h2 { margin:14px 0 12px; font-size:24px }
p { margin:0; color:#5a6b62; font-size:14px }
strong { display:block; margin:2px 0 6px; font-size:42px; line-height:1.3; overflow-wrap:anywhere }
.primary { min-height:52px; margin-top:22px }
@keyframes pop { from { transform:scale(.3); opacity:0 } }
@keyframes draw { from { stroke-dashoffset:1 } }
</style>
