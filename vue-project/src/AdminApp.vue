<script setup lang="ts">
import { onMounted, ref } from 'vue'
type Staff = { username: string; role: string }
type Store = { id: string; name: string; is_open: boolean; email: string | null; has_pin: boolean; pin_locked_until: string | null }
type Session = { access_token: string; refresh_token: string; expires_in: number }

const apiUrl = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '')
const DEFAULT_PIN = '1111' // for new stores; the admin can change it
const loginUsername = ref('admin'), password = ref('')
const staff = ref<Staff | null>(null), stores = ref<Store[]>([])
const storeName = ref(''), storeUsername = ref(''), merchantPin = ref(DEFAULT_PIN)
const pinStoreId = ref<string | null>(null), newPin = ref('')
const currentPassword = ref(''), newPassword = ref(''), confirmPassword = ref('')
const busy = ref(false), message = ref(''), error = ref('')

function session(): Session | null {
  try { return JSON.parse(localStorage.getItem('canteen_staff_session') || 'null') } catch { return null }
}
function save(value: Session | null) {
  if (value) localStorage.setItem('canteen_staff_session', JSON.stringify(value))
  else localStorage.removeItem('canteen_staff_session')
}
async function api(path: string, options: RequestInit = {}, retry = true): Promise<any> {
  const current = session(), headers = new Headers(options.headers)
  headers.set('Content-Type', 'application/json')
  if (current?.access_token) headers.set('Authorization', `Bearer ${current.access_token}`)
  let response = await fetch(`${apiUrl}${path}`, { ...options, headers, cache: 'no-store' })
  if (response.status === 401 && retry && current?.refresh_token) {
    const refreshed = await fetch(`${apiUrl}/staff/refresh`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: current.refresh_token }),
    })
    if (refreshed.ok) { save(await refreshed.json()); return api(path, options, false) }
  }
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.detail || 'ดำเนินการไม่สำเร็จ')
  return data
}
async function load() {
  const [account, list] = await Promise.all([api('/staff/me'), api('/staff/stores')])
  staff.value = account.staff; stores.value = list.stores
}
async function login() {
  busy.value = true; error.value = ''
  try {
    save(await api('/staff/login', { method: 'POST', body: JSON.stringify({ username: loginUsername.value, password: password.value }) }, false))
    password.value = ''; await load()
  } catch (e) { error.value = e instanceof Error ? e.message : 'เข้าสู่ระบบไม่สำเร็จ' }
  finally { busy.value = false }
}
async function createStore() {
  busy.value = true; error.value = ''; message.value = ''
  try {
    await api('/staff/stores', { method: 'POST', body: JSON.stringify({
      store_name: storeName.value, username: storeUsername.value, pin: merchantPin.value,
    }) })
    storeName.value = ''; storeUsername.value = ''; merchantPin.value = DEFAULT_PIN
    message.value = 'สร้างบัญชีร้านค้าเรียบร้อยแล้ว'; await load()
  } catch (e) { error.value = e instanceof Error ? e.message : 'สร้างร้านค้าไม่สำเร็จ' }
  finally { busy.value = false }
}
async function toggle(store: Store) {
  busy.value = true; error.value = ''
  try {
    await api(`/staff/stores/${encodeURIComponent(store.id)}`, {
      method: 'PATCH', body: JSON.stringify({ is_open: !store.is_open }),
    }); await load()
  } catch (e) { error.value = e instanceof Error ? e.message : 'เปลี่ยนสถานะร้านไม่สำเร็จ' }
  finally { busy.value = false }
}
const isLocked = (store: Store) => !!store.pin_locked_until && new Date(store.pin_locked_until) > new Date()
function togglePinForm(store: Store) { pinStoreId.value = pinStoreId.value === store.id ? null : store.id; newPin.value = '' }
async function changeStorePin(store: Store, path: string, options: RequestInit, done: string) {
  busy.value = true; error.value = ''; message.value = ''
  try {
    await api(`/staff/stores/${encodeURIComponent(store.id)}/${path}`, options)
    pinStoreId.value = null; newPin.value = ''; message.value = done; await load()
  } catch (e) { error.value = e instanceof Error ? e.message : 'ดำเนินการไม่สำเร็จ' }
  finally { busy.value = false }
}
const setPin = (store: Store) => changeStorePin(store, 'pin', { method: 'PUT', body: JSON.stringify({ pin: newPin.value }) }, `ตั้ง PIN ของ ${store.name} แล้ว`)
const unlock = (store: Store) => changeStorePin(store, 'unlock', { method: 'POST' }, `ปลดล็อก ${store.name} แล้ว`)
async function changePassword() {
  error.value = ''; message.value = ''
  if (newPassword.value !== confirmPassword.value) { error.value = 'ยืนยันรหัสผ่านใหม่ไม่ตรงกัน'; return }
  busy.value = true
  try {
    await api('/staff/password', { method: 'POST', body: JSON.stringify({
      current_password: currentPassword.value, new_password: newPassword.value,
    }) })
    currentPassword.value = ''; newPassword.value = ''; confirmPassword.value = ''
    message.value = 'เปลี่ยนรหัสผ่านเรียบร้อยแล้ว'
  } catch (e) { error.value = e instanceof Error ? e.message : 'เปลี่ยนรหัสผ่านไม่สำเร็จ' }
  finally { busy.value = false }
}
function logout() { save(null); staff.value = null; stores.value = []; error.value = ''; message.value = '' }
onMounted(async () => {
  if (!apiUrl) { error.value = 'ระบบยังตั้งค่าไม่ครบ'; return }
  if (!session()) return
  busy.value = true; try { await load() } catch { logout() } finally { busy.value = false }
})
</script>

<template>
  <main class="admin-page">
    <header class="admin-header">
      <div><strong>CANTEEN</strong><span>ระบบผู้ดูแล</span></div>
      <button v-if="staff" class="secondary" @click="logout">ออกจากระบบ</button>
    </header>
    <section v-if="!staff" class="admin-login card">
      <span class="eyebrow">สำหรับผู้ดูแลระบบ</span><h1>เข้าสู่ระบบแอดมิน</h1>
      <form @submit.prevent="login">
        <label>ชื่อผู้ใช้<input v-model.trim="loginUsername" type="text" autocomplete="username" required /></label>
        <label>รหัสผ่าน<input v-model="password" type="password" autocomplete="current-password" minlength="8" required /></label>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <button class="primary" :disabled="busy">{{ busy ? 'กำลังเข้าสู่ระบบ…' : 'เข้าสู่ระบบ' }}</button>
      </form>
    </section>
    <template v-else>
      <section class="admin-title">
        <div><span class="eyebrow">เข้าสู่ระบบด้วยชื่อผู้ใช้ {{ staff.username }}</span><h1>จัดการร้านค้า</h1></div>
        <span class="count">{{ stores.length }} ร้าน</span>
      </section>
      <p v-if="message" class="success">{{ message }}</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <div class="admin-grid">
        <section class="card create-card">
          <h2>เพิ่มบัญชีร้านค้า</h2><p>กำหนดชื่อผู้ใช้และ PIN 4 หลักให้เจ้าของร้าน</p>
          <form @submit.prevent="createStore">
            <label>ชื่อร้านค้า<input v-model.trim="storeName" maxlength="100" required placeholder="เช่น ร้านข้าวแกงป้าสม" /></label>
            <label>ชื่อผู้ใช้<input v-model.trim="storeUsername" minlength="3" maxlength="32" pattern="[a-z0-9][a-z0-9._\-]{2,31}" required placeholder="เช่น somshop" /><small>อังกฤษตัวเล็ก ตัวเลข จุด ขีดกลาง หรือขีดล่าง</small></label>
            <label>PIN 4 หลัก<input v-model="merchantPin" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" title="ตัวเลข 4 หลัก" required autocomplete="off" /><small>เจ้าของร้านใช้ PIN นี้เข้าสู่ระบบ</small></label>
            <button class="primary" :disabled="busy">{{ busy ? 'กำลังบันทึก…' : 'สร้างร้านค้า' }}</button>
          </form>
        </section>
        <section class="card store-admin-list">
          <h2>ร้านค้าทั้งหมด</h2>
          <div v-if="stores.length === 0" class="empty">ยังไม่มีร้านค้า</div>
            <article v-for="(store, i) in stores" :key="store.id" class="admin-store-row enter" :style="{ '--i': i }">
            <div><strong>{{ store.name }}</strong><small>ชื่อผู้ใช้ร้านค้า: {{ store.email?.split('@')[0] }}</small>
              <small v-if="isLocked(store)" class="pin-alert">ถูกล็อกเพราะใส่ PIN ผิดหลายครั้ง</small>
              <small v-else-if="!store.has_pin" class="pin-alert">ยังไม่มี PIN ร้านยังเข้าสู่ระบบไม่ได้</small>
            </div>
            <div class="store-row-actions">
            <button v-if="isLocked(store)" class="secondary" :disabled="busy" @click="unlock(store)">ปลดล็อก</button>
            <button class="secondary" :disabled="busy" :aria-expanded="pinStoreId === store.id" @click="togglePinForm(store)">{{ store.has_pin ? 'เปลี่ยน PIN' : 'ตั้ง PIN' }}</button>
            <button :class="['status-button', { closed: !store.is_open }]" :disabled="busy" @click="toggle(store)">
              {{ store.is_open ? 'เปิดร้าน' : 'ปิดร้าน' }}
            </button>
            </div>
            <form v-if="pinStoreId === store.id" class="pin-form" @submit.prevent="setPin(store)">
              <label>PIN ใหม่ 4 หลัก<input v-model="newPin" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" title="ตัวเลข 4 หลัก" required autocomplete="off" /></label>
              <button class="primary" :disabled="busy">บันทึก PIN</button>
            </form>
          </article>
        </section>
        <section class="card create-card">
          <h2>เปลี่ยนรหัสผ่านแอดมิน</h2><p>ใช้ชื่อผู้ใช้เดิมว่า admin และกำหนดรหัสผ่านใหม่ได้ที่นี่</p>
          <form @submit.prevent="changePassword">
            <label>รหัสผ่านปัจจุบัน<input v-model="currentPassword" type="password" minlength="8" required autocomplete="current-password" /></label>
            <label>รหัสผ่านใหม่<input v-model="newPassword" type="password" minlength="8" required autocomplete="new-password" /></label>
            <label>ยืนยันรหัสผ่านใหม่<input v-model="confirmPassword" type="password" minlength="8" required autocomplete="new-password" /></label>
            <button class="primary" :disabled="busy">{{ busy ? 'กำลังเปลี่ยน…' : 'เปลี่ยนรหัสผ่าน' }}</button>
          </form>
        </section>
      </div>
    </template>
  </main>
</template>

<style scoped>
.admin-store-row { flex-wrap:wrap; gap:12px }
.admin-store-row .store-row-actions { display:flex; flex-wrap:wrap; gap:8px }
.store-row-actions .secondary { min-height:44px }
.admin-store-row .pin-alert { color:#a03224 }
.pin-form { flex-basis:100%; grid-template-columns:1fr auto; align-items:end; gap:10px }
.pin-form .primary { width:auto; padding:13px 18px }
</style>
