<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import liff from '@line/liff'

type Customer = { id: string; display_name: string; picture_url: string | null; role: 'customer' }
type Store = { id: string; name: string; is_open: boolean; queue_count: number }
type Product = { id: string; name: string; price: number; stock: number; is_tracking: boolean; image_url: string|null }
type OrderItem = { id: string; name: string; qty: number; price: number }
type CustomerOrder = { id: string; order_code: string; store_name: string; total_price: number; status: string; created_at: string; items: OrderItem[] }

const customer = ref<Customer | null>(null)
const stores = ref<Store[]>([])
const selectedStore = ref<Store | null>(null)
const products = ref<Product[]>([])
const busy = ref(false)
const busyText = ref('กำลังเชื่อมต่อบัญชี…')
const message = ref('')
const ready = ref(false)
const loadingData = ref(false)
const cart = ref<Record<string, number>>({})
const orderResult = ref('')
const orders = ref<CustomerOrder[]>([])
const view = ref<'catalog'|'orders'>('catalog')
let orderTimer: number | undefined
const liffId = import.meta.env.VITE_LIFF_ID?.trim()
const apiUrl = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '')
const pageTitle = computed(() => view.value === 'orders' ? 'คำสั่งซื้อของฉัน' : selectedStore.value ? selectedStore.value.name : 'เลือกร้านอาหาร')
const activeOrderCount = computed(() => orders.value.filter(order => order.status === 'pending' || order.status === 'cooking').length)
const statusText: Record<string,string> = { pending:'รอร้านรับออเดอร์', cooking:'ร้านกำลังทำอาหาร', completed:'รับอาหารได้แล้ว', cancelled:'ยกเลิกแล้ว', failed:'ล้มเหลว (ค้างเกิน 24 ชม.)' }

async function api(path: string, options: { method?: string; body?: string } = {}) {
  const token = liff.getIDToken()
  if (!token) throw new Error('กรุณาเปิดระบบผ่าน LINE อีกครั้ง')
  const method = options.method || 'GET'
  const attempts = method === 'GET' ? 3 : 1
  let response: Response | undefined
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      response = await fetch(`${apiUrl}${path}`, {
        method, body: options.body,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        cache: 'no-store', signal: AbortSignal.timeout(30000),
      })
      break
    } catch (error) {
      if (attempt === attempts) throw new Error('เซิร์ฟเวอร์กำลังเริ่มทำงาน กรุณารอสักครู่แล้วลองอีกครั้ง')
      busyText.value = 'กำลังเปิดระบบ อาจใช้เวลาประมาณ 1 นาที…'
      await new Promise(resolve => window.setTimeout(resolve, 1500))
    }
  }
  if (!response) throw new Error('ไม่สามารถเชื่อมต่อระบบได้ กรุณาลองอีกครั้ง')
  const data = await response.json().catch(() => ({}))
  if (response.status === 401) throw new Error('การเข้าสู่ระบบหมดอายุ กรุณาเปิดระบบผ่าน LINE อีกครั้ง')
  if (!response.ok) throw new Error(data.detail || 'ดำเนินการไม่สำเร็จ กรุณาลองใหม่')
  return data
}

const STORES_CACHE = 'canteen.stores'
function readCachedStores(): Store[] {
  try { const value = JSON.parse(localStorage.getItem(STORES_CACHE) || '[]'); return Array.isArray(value) ? value : [] } catch { return [] }
}
async function loadStores() {
  const catalog = await api('/customer/stores')
  stores.value = catalog.stores
  try { localStorage.setItem(STORES_CACHE, JSON.stringify(catalog.stores)) } catch { /* storage may be blocked */ }
}

function loadAccount() {
  // Show the screen right away: name and picture come from the LINE token
  // already on the phone, and the last store list is shown until fresh data arrives.
  const profile = liff.getDecodedIDToken()
  customer.value = { id: '', display_name: profile?.name || 'ลูกค้า LINE', picture_url: profile?.picture || null, role: 'customer' }
  stores.value = readCachedStores()
  loadingData.value = true
  Promise.all([loadStores(), loadOrders()])
    .catch(error => { message.value = error instanceof Error ? error.message : 'โหลดข้อมูลไม่สำเร็จ' })
    .finally(() => { loadingData.value = false })
}

async function loadOrders() { const data = await api('/customer/orders'); orders.value = data.orders }
function showOrders(){view.value='orders';selectedStore.value=null;message.value='';loadOrders().catch(error=>{message.value=error instanceof Error?error.message:'โหลดคำสั่งซื้อไม่สำเร็จ'})}
function showCatalog(){view.value='catalog';selectedStore.value=null;products.value=[];message.value=''}

async function openStore(store: Store) {
  busy.value = true; message.value = ''
  try {
    const data = await api(`/customer/stores/${encodeURIComponent(store.id)}/products`)
    selectedStore.value = store
    products.value = data.products
  } catch (error) { message.value = error instanceof Error ? error.message : 'โหลดข้อมูลไม่สำเร็จ' }
  finally { busy.value = false }
}

function backToStores() { selectedStore.value = null; products.value = []; cart.value = {}; message.value = '' }
const cartCount = computed(() => Object.values(cart.value).reduce((a,b)=>a+b,0))
const cartTotal = computed(() => products.value.reduce((sum,p)=>sum+(cart.value[p.id]||0)*Number(p.price),0))
function changeQty(product: Product, delta: number) { const next=(cart.value[product.id]||0)+delta; if(next<=0) delete cart.value[product.id]; else if(!product.is_tracking||next<=product.stock) cart.value[product.id]=next }
async function placeOrder() { if(!selectedStore.value||!cartCount.value)return; busy.value=true;message.value='';try{const data=await api('/customer/orders',{method:'POST',body:JSON.stringify({store_id:selectedStore.value.id,items:Object.entries(cart.value).map(([product_id,qty])=>({product_id,qty}))})});orderResult.value=`สั่งอาหารสำเร็จ เลขออเดอร์ ${data.order.order_code}`;cart.value={};await loadOrders();view.value='orders';selectedStore.value=null}catch(error){message.value=error instanceof Error?error.message:'สั่งอาหารไม่สำเร็จ'}finally{busy.value=false} }

async function start() {
  busy.value = true; busyText.value = 'กำลังเชื่อมต่อบัญชี…'; message.value = ''
  try {
    if (!liffId || !apiUrl) throw new Error('ระบบยังตั้งค่าไม่ครบ')
    await liff.init({ liffId }); ready.value = true
    if (liff.isLoggedIn()) { loadAccount(); orderTimer=window.setInterval(()=>loadOrders().catch(()=>{}),8000) }
  } catch (error) { message.value = error instanceof Error ? error.message : 'เปิดระบบไม่สำเร็จ' }
  finally { busy.value = false }
}

function login() { if (ready.value) liff.login({ redirectUri: window.location.origin + '/' }) }
onMounted(start)
onUnmounted(()=>{if(orderTimer)window.clearInterval(orderTimer)})
</script>

<template>
  <main class="page">
    <header class="topbar">
      <button v-if="selectedStore" class="icon-button" aria-label="ย้อนกลับ" @click="backToStores">←</button>
      <div><strong>CANTEEN</strong><span>สำหรับลูกค้า</span></div>
      <img v-if="customer?.picture_url" :src="customer.picture_url" alt="รูปโปรไฟล์ LINE" class="avatar" />
    </header>

    <section v-if="!customer" class="login-card" :aria-busy="busy">
      <span class="eyebrow">มื้ออร่อย เริ่มที่นี่</span>
      <h1>โรงอาหาร<br />ในมือคุณ</h1>
      <p class="intro">เชื่อมต่อบัญชี LINE เพื่อเลือกร้านและดูเมนูอาหาร</p>
      <p v-if="busy" class="notice">{{ busyText }}</p>
      <p v-else-if="message" role="alert" class="error">{{ message }}</p>
      <button v-if="ready && !liff.isLoggedIn()" class="primary" @click="login">เข้าสู่ระบบด้วย LINE</button>
      <button v-else-if="!busy && message" class="primary" @click="start">ลองอีกครั้ง</button>
    </section>

    <section v-else class="content">
      <div class="greeting"><span>สวัสดี</span><strong>{{ customer.display_name }}</strong></div>
      <nav class="customer-tabs"><button :class="{active:view==='catalog'}" @click="showCatalog">สั่งอาหาร</button><button :class="{active:view==='orders'}" @click="showOrders">คำสั่งซื้อของฉัน <span v-if="activeOrderCount">{{activeOrderCount}}</span></button></nav>
      <h1 class="section-title">{{ pageTitle }}</h1>
      <p v-if="message" role="alert" class="error">{{ message }}</p>
      <div v-if="busy" class="notice">กำลังโหลด…</div>

      <div v-else-if="view==='orders'" class="customer-orders">
        <article v-for="order in orders" :key="order.id" class="customer-order-card card">
          <header><div><strong>{{order.order_code}}</strong><small>{{order.store_name}}</small></div><span :class="['order-status',order.status]">{{statusText[order.status]||order.status}}</span></header>
          <ul><li v-for="item in order.items" :key="item.id"><span>{{item.qty}} × {{item.name}}</span><span>฿{{Number(item.qty*item.price).toFixed(0)}}</span></li></ul>
          <footer><small>{{new Date(order.created_at).toLocaleString('th-TH',{timeZone:'Asia/Bangkok'})}}</small><b>รวม ฿{{Number(order.total_price).toFixed(0)}}</b></footer>
        </article>
        <div v-if="orders.length===0 && loadingData" class="notice">กำลังโหลดคำสั่งซื้อ…</div>
        <div v-else-if="orders.length===0" class="empty">ยังไม่มีคำสั่งซื้อ</div>
      </div>
      <div v-else-if="!selectedStore" class="store-list">
        <button v-for="store in stores" :key="store.id" class="store-card" @click="openStore(store)">
          <span class="store-icon">⌂</span>
          <span class="store-info"><strong>{{ store.name }}</strong><small>รออยู่ {{ store.queue_count }} คิว</small></span>
          <span class="arrow">›</span>
        </button>
        <div v-if="stores.length === 0 && loadingData" class="notice">กำลังโหลดร้านค้า…</div>
        <div v-else-if="stores.length === 0" class="empty">ยังไม่มีร้านค้าเปิดให้บริการ</div>
      </div>

      <div v-else class="product-list">
        <article v-for="product in products" :key="product.id" class="product-card">
          <img v-if="product.image_url" :src="product.image_url" class="product-image" alt="" /><div><h2>{{ product.name }}</h2><p>฿{{ Number(product.price).toFixed(0) }}</p></div>
          <span v-if="product.is_tracking" :class="['stock', { out: product.stock <= 0 }]">
            {{ product.stock > 0 ? `เหลือ ${product.stock}` : 'หมด' }}
          </span>
          <div class="qty"><button @click="changeQty(product,-1)">−</button><b>{{cart[product.id]||0}}</b><button :disabled="product.is_tracking&&product.stock<=0" @click="changeQty(product,1)">+</button></div>
        </article>
        <div v-if="products.length === 0" class="empty">ร้านนี้ยังไม่มีเมนูอาหาร</div>
        <div v-if="orderResult" class="success">{{orderResult}}</div>
        <div v-if="cartCount" class="cart-bar"><span>{{cartCount}} รายการ · ฿{{cartTotal.toFixed(0)}}</span><button @click="placeOrder" :disabled="busy">ยืนยันสั่งอาหาร</button></div>
      </div>
    </section>
    <footer>ระบบใหม่ · Vue + FastAPI + Supabase</footer>
  </main>
</template>
