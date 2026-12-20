<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import SkeletonCards from './SkeletonCards.vue'

type Session = { access_token: string; refresh_token: string; expires_in: number }
type Profile = { id: string; name: string; is_open: boolean; has_pin: boolean }

const props = defineProps<{ apiUrl: string; busy: boolean; error: string }>()
const emit = defineEmits<{ session: [value: Session] }>()

const PIN_LENGTH = 4
const COLORS = ['#087d46', '#b4541a', '#1f5f8b', '#8a3a5c', '#5b4a9c', '#7a6210', '#0f6f70', '#a03224']
const profiles = ref<Profile[] | null>(null), selected = ref<Profile | null>(null)
const pin = ref(''), checking = ref(false), message = ref(''), shaking = ref(false)
const pinHeading = ref<HTMLElement | null>(null), picker = ref<HTMLElement | null>(null)
const working = computed(() => checking.value || props.busy)
const shownError = computed(() => message.value || props.error)

// Keeps a store's colour the same when other stores are added or renamed.
const color = (id: string) => COLORS[[...id].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7) % COLORS.length]
// Thai names can start with a leading vowel (เ แ โ ใ ไ), which is not a useful initial.
const initial = (name: string) => [...name.replace(/^ร้าน\s*/, '')].find(char => /[\p{L}\p{N}]/u.test(char) && !/[เ-ไ]/.test(char)) ?? name.charAt(0)

async function request(path: string, options: RequestInit = {}) {
  const response = await fetch(`${props.apiUrl}${path}`, { ...options, cache: 'no-store' })
    .catch(() => { throw new Error('เชื่อมต่อระบบไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่') })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'ดำเนินการไม่สำเร็จ')
  return data
}
async function loadProfiles() {
  message.value = ''
  try { profiles.value = (await request('/staff/profiles')).stores }
  catch (e) { message.value = e instanceof Error ? e.message : 'โหลดรายชื่อร้านไม่สำเร็จ' }
}
async function choose(profile: Profile) {
  selected.value = profile; pin.value = ''; message.value = ''
  await nextTick()
  pinHeading.value?.focus()
}
async function back() {
  const previous = selected.value?.id
  selected.value = null; pin.value = ''; message.value = ''
  await nextTick()
  picker.value?.querySelector<HTMLElement>(`[data-store="${previous}"]`)?.focus()
  loadProfiles() // the admin may just have set a PIN
}
function press(digit: string) {
  if (working.value || !selected.value?.has_pin || pin.value.length >= PIN_LENGTH) return
  message.value = ''
  pin.value += digit
  if (pin.value.length === PIN_LENGTH) submit()
}
function erase() { if (!working.value) pin.value = pin.value.slice(0, -1) }
async function submit() {
  if (!selected.value) return
  checking.value = true
  try {
    emit('session', await request('/staff/pin-login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ store_id: selected.value.id, pin: pin.value }),
    }))
  } catch (e) {
    message.value = e instanceof Error ? e.message : 'เข้าสู่ระบบไม่สำเร็จ'
    pin.value = ''
    shaking.value = false; await nextTick(); shaking.value = true
  } finally { checking.value = false }
}
function onKey(event: KeyboardEvent) {
  if (!selected.value || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return
  if (/^[0-9]$/.test(event.key)) press(event.key)
  else if (event.key === 'Backspace') erase()
  else if (event.key === 'Escape' && !working.value) back()
}
// The PIN was right but the dashboard did not load: let them try again.
watch(() => props.busy, busy => { if (!busy) pin.value = '' })
onMounted(() => { loadProfiles(); window.addEventListener('keydown', onKey) })
onUnmounted(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <section v-if="!selected" ref="picker" class="picker">
    <h1>ร้านไหนกำลังเข้าใช้งาน?</h1>
    <div v-if="shownError" class="picker-message">
      <p class="error" role="alert">{{ shownError }}</p>
      <button v-if="!profiles" class="secondary" @click="loadProfiles">ลองใหม่</button>
    </div>
    <SkeletonCards v-else-if="!profiles" label="กำลังโหลดรายชื่อร้าน" />
    <p v-if="profiles && !profiles.length" class="empty">ยังไม่มีร้านค้า ให้แอดมินเพิ่มร้านก่อน</p>
    <ul v-else-if="profiles" class="profiles">
      <li v-for="(profile, i) in profiles" :key="profile.id" class="enter" :style="{ '--i': i }">
        <button class="profile" :data-store="profile.id" @click="choose(profile)">
          <span class="tile" :style="{ background: color(profile.id) }" aria-hidden="true">{{ initial(profile.name) }}</span>
          <strong>{{ profile.name }}</strong>
          <small v-if="!profile.has_pin">ยังไม่มี PIN</small>
          <small v-else-if="!profile.is_open">ร้านปิดอยู่</small>
        </button>
      </li>
    </ul>
  </section>

  <section v-else class="pin">
    <span class="tile small" :style="{ background: color(selected.id) }" aria-hidden="true">{{ initial(selected.name) }}</span>
    <h1 ref="pinHeading" tabindex="-1">{{ selected.name }}</h1>
    <template v-if="selected.has_pin">
      <p class="hint">{{ working ? 'กำลังเข้าสู่ระบบ…' : 'ใส่ PIN 4 หลัก' }}</p>
      <div :class="['dots', { shaking, working }]" role="img" :aria-label="`ใส่แล้ว ${pin.length} จาก ${PIN_LENGTH} หลัก`" @animationend="shaking = false">
        <i v-for="n in PIN_LENGTH" :key="n" :class="{ filled: n <= pin.length }"></i>
      </div>
      <p class="pin-error" role="alert">{{ shownError }}</p>
      <div class="keypad">
        <button v-for="n in 9" :key="n" :disabled="working" @click="press(String(n))">{{ n }}</button>
        <button class="text-key" :disabled="working" @click="back">กลับ</button>
        <button :disabled="working" @click="press('0')">0</button>
        <button class="text-key" :disabled="working || !pin" @click="erase">ลบ</button>
      </div>
    </template>
    <template v-else>
      <p class="notice">ร้านนี้ยังไม่มี PIN ให้แอดมินตั้ง PIN ก่อน</p>
      <button class="secondary" @click="back">กลับไปเลือกร้าน</button>
    </template>
  </section>
</template>

<style scoped>
.picker { padding-top:clamp(8px,7vh,72px) }
.picker h1 { margin:0 0 36px; font-size:clamp(26px,5vw,38px); line-height:1.4; text-align:center; text-wrap:balance }
.picker-message { display:grid; justify-items:center; gap:14px; margin-bottom:24px }.picker-message p { margin:0 }
.profiles { display:flex; flex-wrap:wrap; justify-content:center; gap:28px 24px; margin:0; padding:0; list-style:none }
.profiles li { width:136px }
.profile { display:grid; justify-items:center; gap:4px; width:100%; padding:0; border:0; border-radius:26px; background:none; color:inherit; cursor:pointer }
.profile strong { margin-top:8px; font-weight:600; line-height:1.45; overflow-wrap:anywhere }
.profile small { color:#5a6b62; font-size:13px }
.tile { display:grid; place-items:center; width:136px; aspect-ratio:1; border-radius:26px; color:white; font-size:58px; font-weight:600; line-height:1; transition:box-shadow .18s }
.profile:hover .tile,.profile:focus-visible .tile { box-shadow:0 0 0 4px #f3f5ef,0 0 0 8px #173e32 }
.profile:focus-visible { outline:none }
.tile.small { width:84px; border-radius:20px; font-size:36px }

.pin { display:grid; justify-items:center; width:100%; max-width:320px; margin:auto; padding-top:clamp(0px,3vh,32px); text-align:center }
.pin h1 { margin:14px 0 0; font-size:26px; line-height:1.4; outline:none; overflow-wrap:anywhere }
.hint { margin:4px 0 20px; color:#5a6b62 }
.dots { display:flex; gap:20px }
.dots i { width:18px; height:18px; border:2px solid #687e63; border-radius:50%; transition:background-color .12s,border-color .12s,transform .16s cubic-bezier(.3,1.5,.5,1) }
.dots i.filled { border-color:#087d46; background:#087d46; transform:scale(1.12) }
.dots.working { opacity:.55 }
.dots.shaking { animation:shake .38s ease-in-out }
@keyframes shake { 20%,60% { transform:translateX(-9px) } 40%,80% { transform:translateX(9px) } }
.pin-error { min-height:3em; margin:14px 0 6px; color:#a03224; font-size:14px; line-height:1.5; white-space:pre-line }
.keypad { display:grid; grid-template-columns:repeat(3,76px); gap:14px 22px }
.keypad button { height:76px; padding:0; border:1px solid #dfe5da; border-radius:50%; background:white; color:#173e32; font-size:27px; font-weight:500; cursor:pointer }
.keypad button:hover:not(:disabled) { border-color:#92ae9d }
.keypad button:focus-visible { outline:3px solid #087d46; outline-offset:2px }
.keypad .text-key { border-color:transparent; background:none; font-size:16px }
.pin .notice { margin:20px 0 }
@media(max-width:480px) {
  .profiles { gap:24px 20px }.profiles li { width:120px }.profiles .tile { width:120px; font-size:50px }
}
@media(max-height:680px) {
  .tile.small { display:none }.hint { margin-bottom:12px }.pin-error { margin:8px 0 2px }
  .keypad { gap:8px 22px; grid-template-columns:repeat(3,64px) }.keypad button { height:64px }
}
</style>
