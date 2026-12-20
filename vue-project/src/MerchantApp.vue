<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import QRCode from 'qrcode'
import BillList from './components/BillList.vue'
import MerchantLogin from './components/MerchantLogin.vue'
import PeriodPicker, { type Period } from './components/PeriodPicker.vue'
import QtyStepper from './components/QtyStepper.vue'
import RollingNumber from './components/RollingNumber.vue'
import SkeletonCards from './components/SkeletonCards.vue'
import { prefersReducedMotion, useChangeHighlight } from './motion'
import { shrinkImage } from './image'
type Session = { access_token: string; refresh_token: string; expires_in: number }
type Store = { id: string; name: string; is_open: boolean }
type Product = { id: string; name: string; price: number; cost: number; stock: number; is_tracking: boolean; image_url:string|null }
type Item = { id: string; name: string; qty: number; price: number }
type Order = { id: string; order_code: string; customer_name: string; order_type: string; total_price: number; status: string; created_at: string; items: Item[] }

const apiUrl = import.meta.env.VITE_API_URL?.replace(/\/$/, '') ?? ''
const store = ref<Store | null>(null)
const products = ref<Product[]>([]), orders = ref<Order[]>([]), tab = ref<'orders'|'counter'|'menu'|'report'|'ledger'>('orders')
const name = ref(''), price = ref<number | null>(null), cost = ref<number>(0), stock = ref<number>(0), tracking = ref(false)
const editingId = ref<string | null>(null), busy = ref(false), error = ref(''), message = ref('')
const activeOrders = computed(() => orders.value.filter(o => o.status === 'pending' || o.status === 'cooking'))
const bangkokToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
const reportDay=ref(bangkokToday()),expenseDate=ref(bangkokToday()),report=ref<any>(null),expenseDescription=ref(''),expenseAmount=ref<number|null>(null)
const uploadingId = ref<string | null>(null)
const counterCart=ref<Record<string,number>>({}),counterCustomer=ref(''),ticket=ref<any>(null)
const counterCount=computed(()=>Object.values(counterCart.value).reduce((sum,qty)=>sum+qty,0))
const counterTotal=computed(()=>products.value.reduce((sum,product)=>sum+(counterCart.value[product.id]||0)*Number(product.price),0))
let orderTimer: number | undefined
const { changed, reset: resetChanges } = useChangeHighlight(() => orders.value)
const newOrderCount = computed(() => activeOrders.value.filter(order => changed.value[order.id] === 'new').length)
const restoring = ref(!!readSession()) // reopening with a saved login: do not flash the store picker
const savingStatus = ref(''), ticketCard = ref<HTMLElement | null>(null)
const scrollBehavior = () => prefersReducedMotion() ? 'auto' as const : 'smooth' as const
function centerTab(event: MouseEvent) { (event.target as HTMLElement).closest('button')?.scrollIntoView({ behavior: scrollBehavior(), inline: 'center', block: 'nearest' }) }

function readSession(): Session | null { try { return JSON.parse(localStorage.getItem('canteen_merchant_session') || 'null') } catch { return null } }
function saveSession(value: Session | null) { value ? localStorage.setItem('canteen_merchant_session', JSON.stringify(value)) : localStorage.removeItem('canteen_merchant_session') }
async function api(path: string, options: RequestInit = {}, retry = true): Promise<any> {
  const current = readSession(), headers = new Headers(options.headers)
  if (!(options.body instanceof FormData)) headers.set('Content-Type', 'application/json')
  if (current?.access_token) headers.set('Authorization', `Bearer ${current.access_token}`)
  const response = await fetch(`${apiUrl}${path}`, { ...options, headers, cache: 'no-store' })
  if (response.status === 401 && retry && current?.refresh_token) {
    const refreshed = await fetch(`${apiUrl}/staff/refresh`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({refresh_token:current.refresh_token}) })
    if (refreshed.ok) { saveSession(await refreshed.json()); return api(path, options, false) }
  }
  const data = await response.json().catch(() => ({})); if (!response.ok) throw new Error(data.detail || 'ดำเนินการไม่สำเร็จ'); return data
}
async function load() { const data = await api('/merchant/dashboard'); store.value=data.store; products.value=data.products; orders.value=data.orders }
async function refreshOrders(){try{await load()}catch(e){error.value=e instanceof Error?e.message:'โหลดออเดอร์ไม่สำเร็จ'}}
function startOrderRefresh(){if(orderTimer)window.clearInterval(orderTimer);orderTimer=window.setInterval(()=>{if(store.value&&!busy.value)refreshOrders()},8000)}
async function startSession(value: Session) {
  busy.value=true; error.value=''
  try { saveSession(value); await load(); startOrderRefresh() }
  catch(e){ error.value=e instanceof Error?e.message:'เข้าสู่ระบบไม่สำเร็จ'; saveSession(null) } finally { busy.value=false }
}
function resetForm(){ editingId.value=null; name.value=''; price.value=null; cost.value=0; stock.value=0; tracking.value=false }
function edit(product: Product){ editingId.value=product.id; name.value=product.name; price.value=Number(product.price); cost.value=Number(product.cost); stock.value=product.stock; tracking.value=product.is_tracking; tab.value='menu' }
async function saveProduct(){ busy.value=true; error.value=''; message.value=''; try {
  const body=JSON.stringify({name:name.value,price:price.value,cost:cost.value,stock:stock.value,is_tracking:tracking.value})
  await api(editingId.value?`/merchant/products/${editingId.value}`:'/merchant/products',{method:editingId.value?'PUT':'POST',body})
  message.value=editingId.value?'แก้ไขเมนูแล้ว':'เพิ่มเมนูแล้ว'; resetForm(); await load()
 }catch(e){error.value=e instanceof Error?e.message:'บันทึกเมนูไม่สำเร็จ'}finally{busy.value=false}}
async function setStatus(order: Order, status: string){ busy.value=true; savingStatus.value=order.id+status; error.value=''; try{await api(`/merchant/orders/${order.id}`,{method:'PATCH',body:JSON.stringify({status})});await load()}catch(e){error.value=e instanceof Error?e.message:'เปลี่ยนสถานะไม่สำเร็จ'}finally{busy.value=false;savingStatus.value=''}}
async function toggleOpen(){if(!store.value)return;const is_open=!store.value.is_open;busy.value=true;error.value='';message.value='';try{store.value=(await api('/merchant/store',{method:'PATCH',body:JSON.stringify({is_open})})).store;message.value=is_open?'เปิดรับออเดอร์แล้ว':'ปิดรับออเดอร์แล้ว ลูกค้าจะไม่เห็นร้านนี้ แต่ยังสั่งหน้าร้านได้'}catch(e){error.value=e instanceof Error?e.message:'เปลี่ยนสถานะร้านไม่สำเร็จ'}finally{busy.value=false}}
function changeCounterQty(product:Product,delta:number){const next=(counterCart.value[product.id]||0)+delta;if(next<=0)delete counterCart.value[product.id];else if(!product.is_tracking||next<=product.stock)counterCart.value[product.id]=next}
async function createCounterOrder(){if(!counterCount.value)return;busy.value=true;error.value='';try{const selected=products.value.filter(product=>counterCart.value[product.id]).map(product=>({name:product.name,qty:counterCart.value[product.id],price:Number(product.price)}));const data=await api('/merchant/walk-in-orders',{method:'POST',body:JSON.stringify({customer_name:counterCustomer.value||'ลูกค้าหน้าร้าน',items:Object.entries(counterCart.value).map(([product_id,qty])=>({product_id,qty}))})});const trackingUrl=`${window.location.origin}${data.order.tracking_path}`;ticket.value={...data.order,items:selected,trackingUrl,qr:await QRCode.toDataURL(trackingUrl,{width:280,margin:1})};counterCart.value={};counterCustomer.value='';await nextTick();ticketCard.value?.scrollIntoView({behavior:scrollBehavior(),block:'nearest'});await load()}catch(e){error.value=e instanceof Error?e.message:'สร้างออเดอร์หน้าร้านไม่สำเร็จ'}finally{busy.value=false}}
function printTicket(){window.print()}
async function uploadImage(product:Product,event:Event){const input=event.target as HTMLInputElement;const file=input.files?.[0];if(!file)return;uploadingId.value=product.id;error.value='';message.value='';try{const form=new FormData();form.append('image',await shrinkImage(file));await api(`/merchant/products/${product.id}/image`,{method:'POST',body:form});message.value=`เพิ่มรูป ${product.name} แล้ว`;await load()}catch(e){error.value=e instanceof Error?e.message:'อัปโหลดไม่สำเร็จ'}finally{uploadingId.value=null;input.value=''}}
const period=ref<Period>('day')
// Dates are plain YYYY-MM-DD strings, so do the maths in UTC to avoid time zone shifts.
const thaiDate=(value:string,options:Intl.DateTimeFormatOptions)=>new Date(`${value}T00:00:00Z`).toLocaleDateString('th-TH',{timeZone:'UTC',...options})
const periodLabel=computed(()=>{
  const data=report.value;if(!data?.start)return ''
  if(data.period==='month')return thaiDate(data.start,{month:'long',year:'numeric'})
  if(data.period==='week')return `${thaiDate(data.start,{day:'numeric',month:'short'})} – ${thaiDate(data.end,{day:'numeric',month:'short',year:'numeric'})}`
  return thaiDate(data.start,{weekday:'long',day:'numeric',month:'long',year:'numeric'})
})
let reportRequest=0
async function loadReport(){
  if(!reportDay.value)return
  const wanted=period.value,request=++reportRequest
  if(editingExpense.value)resetExpenseForm()
  deletingExpense.value=''
  if(report.value?.period!==wanted)report.value=null
  busy.value=true
  try{const data=await api(`/merchant/reports/daily?day=${reportDay.value}&period=${wanted}`);if(request===reportRequest){report.value=data;const today=bangkokToday();expenseDate.value=data.start<=today&&today<=data.end?today:data.start}}
  catch(e){if(request===reportRequest)error.value=e instanceof Error?e.message:'โหลดรายงานไม่สำเร็จ'}finally{if(request===reportRequest)busy.value=false}
}
function setPeriod(value:Period){period.value=value;loadReport()}
function movePeriod(step:number){
  const date=new Date(`${reportDay.value}T00:00:00Z`)
  if(period.value==='month')date.setUTCMonth(date.getUTCMonth()+step,1)
  else date.setUTCDate(date.getUTCDate()+step*(period.value==='week'?7:1))
  reportDay.value=date.toISOString().slice(0,10);loadReport()
}
function showDay(day:string){reportDay.value=day;setPeriod('day')}
async function voidBill(bill:{id:string;code:string;reason:string;restock:boolean}){
  busy.value=true;error.value='';message.value=''
  try{await api(`/merchant/orders/${bill.id}/void`,{method:'POST',body:JSON.stringify({reason:bill.reason,restock:bill.restock})});message.value=`วอยด์บิล ${bill.code} แล้ว`;await Promise.all([loadReport(),load()])}
  catch(e){error.value=e instanceof Error?e.message:'วอยด์บิลไม่สำเร็จ'}finally{busy.value=false}
}
type Expense = { id: string; description: string; amount: number; expense_date: string }
const editingExpense=ref(''),deletingExpense=ref('')
function resetExpenseForm(){editingExpense.value='';deletingExpense.value='';expenseDescription.value='';expenseAmount.value=null}
async function editExpense(item:Expense){
  deletingExpense.value='';editingExpense.value=item.id;expenseDescription.value=item.description;expenseAmount.value=Number(item.amount);expenseDate.value=item.expense_date
  error.value='';message.value='';await nextTick();document.querySelector('.ledger-form')?.scrollIntoView({behavior:scrollBehavior(),block:'center'})
}
async function saveExpense(){
  if(!expenseAmount.value)return
  const id=editingExpense.value,date=thaiDate(expenseDate.value,{day:'numeric',month:'short',year:'numeric'})
  busy.value=true;error.value='';message.value=''
  try{await api(id?`/merchant/expenses/${id}`:'/merchant/expenses',{method:id?'PUT':'POST',body:JSON.stringify({description:expenseDescription.value,amount:expenseAmount.value,expense_date:expenseDate.value})});resetExpenseForm();message.value=id?`แก้ไขรายจ่ายแล้ว (วันที่ ${date})`:`บันทึกรายจ่ายของวันที่ ${date} แล้ว`;await loadReport()}
  catch(e){error.value=e instanceof Error?e.message:'บันทึกรายจ่ายไม่สำเร็จ'}finally{busy.value=false}
}
async function deleteExpense(item:Expense){
  busy.value=true;error.value='';message.value=''
  try{await api(`/merchant/expenses/${item.id}`,{method:'DELETE'});resetExpenseForm();message.value=`ลบรายจ่าย ${item.description} แล้ว`;await loadReport()}
  catch(e){error.value=e instanceof Error?e.message:'ลบรายจ่ายไม่สำเร็จ'}finally{busy.value=false}
}
function logout(){if(orderTimer)window.clearInterval(orderTimer);saveSession(null);store.value=null;products.value=[];orders.value=[];report.value=null;resetExpenseForm();resetChanges();error.value='';message.value=''}
onMounted(async()=>{if(!readSession())return;busy.value=true;try{await load();startOrderRefresh()}catch{logout()}finally{busy.value=false;restoring.value=false}})
onUnmounted(()=>{if(orderTimer)window.clearInterval(orderTimer)})
</script>

<template>
<main class="merchant-page">
  <header class="merchant-header"><div><strong>CANTEEN</strong><span>ระบบร้านค้า</span></div><button v-if="store" class="secondary" @click="logout">ออกจากระบบ</button></header>
  <SkeletonCards v-if="!store&&restoring" label="กำลังโหลดร้านค้า" />
  <MerchantLogin v-else-if="!store" :api-url="apiUrl" :busy="busy" :error="error" @session="startSession" />
  <template v-else>
    <section class="merchant-title"><div><span class="eyebrow">หน้าร้าน</span><h1>{{store.name}}</h1></div><button type="button" role="switch" :aria-checked="store.is_open" aria-label="เปิดรับออเดอร์" :class="['open-switch',{closed:!store.is_open}]" :disabled="busy" @click="toggleOpen"><span>{{store.is_open?'เปิดรับออเดอร์':'ปิดรับออเดอร์'}}</span><i aria-hidden="true"></i></button></section>
    <nav class="merchant-tabs" @click="centerTab"><button :class="{active:tab==='orders'}" @click="tab='orders'">ออเดอร์ <span>{{activeOrders.length}}</span></button><button :class="{active:tab==='counter'}" @click="tab='counter'">สั่งหน้าร้าน</button><button :class="{active:tab==='menu'}" @click="tab='menu'">เมนูอาหาร <span>{{products.length}}</span></button><button :class="{active:tab==='report'}" @click="tab='report';loadReport()">สรุปยอด</button><button :class="{active:tab==='ledger'}" @click="tab='ledger';loadReport()">รายรับ-รายจ่าย</button></nav>
    <p v-if="message" class="success">{{message}}</p><p v-if="error" class="error">{{error}}</p>
    <span class="sr-only" role="status">{{newOrderCount?`มีออเดอร์ใหม่ ${newOrderCount} รายการ`:''}}</span>
    <div v-if="tab==='orders'" class="order-toolbar"><span>อัปเดตอัตโนมัติทุก 8 วินาที</span><button class="secondary" :disabled="busy" @click="refreshOrders">รีเฟรชตอนนี้</button></div>
    <TransitionGroup v-if="tab==='orders'" tag="section" name="cards" class="order-grid">
      <div v-if="activeOrders.length===0" key="empty" class="empty card">ยังไม่มีออเดอร์ใหม่</div>
      <article v-for="(order, i) in activeOrders" :key="order.id" :class="['order-card','card','enter',order.status,{changed:changed[order.id]}]" :style="{'--i':i}"><header><div><strong>{{order.order_code}} <em v-if="order.status==='pending'">รอรับ</em></strong><small>{{order.customer_name||'ลูกค้า'}}</small></div><b>฿{{Number(order.total_price).toFixed(0)}}</b></header>
        <ul><li v-for="item in order.items" :key="item.id"><span>{{item.qty}} × {{item.name}}</span><span>฿{{Number(item.price*item.qty).toFixed(0)}}</span></li></ul>
        <div class="order-actions"><button v-if="order.status==='pending'" class="cook" :disabled="busy" @click="setStatus(order,'cooking')">{{savingStatus===order.id+'cooking'?'กำลังบันทึก…':'รับออเดอร์'}}</button><button v-else class="done" :disabled="busy" @click="setStatus(order,'completed')">{{savingStatus===order.id+'completed'?'กำลังบันทึก…':'ทำเสร็จแล้ว'}}</button><button class="cancel" :disabled="busy" @click="setStatus(order,'cancelled')">ยกเลิก</button></div>
      </article>
    </TransitionGroup>
    <section v-else-if="tab==='counter'" class="counter-layout"><div class="card counter-order"><h2>รับออเดอร์หน้าร้าน</h2><label>ชื่อลูกค้า (ไม่บังคับ)<input v-model.trim="counterCustomer" maxlength="100" placeholder="เช่น คุณเอ" /></label><div class="counter-products"><article v-for="product in products" :key="product.id"><div><strong>{{product.name}}</strong><small>฿{{Number(product.price).toFixed(0)}} · {{product.is_tracking?`เหลือ ${product.stock}`:'มีจำหน่าย'}}</small></div><QtyStepper :qty="counterCart[product.id]||0" :max="product.is_tracking?product.stock:undefined" :disabled="busy" :label="product.name" @change="delta=>changeCounterQty(product,delta)" /></article></div><div v-if="counterCount" class="counter-checkout"><span>{{counterCount}} ชิ้น · <RollingNumber :value="counterTotal" prefix="฿" /></span><button class="primary" :disabled="busy" @click="createCounterOrder">ออกบัตรคิว</button></div></div>
      <div v-if="ticket" ref="ticketCard" :key="ticket.order_code" class="card queue-ticket"><div class="ticket-print"><strong>{{store.name}}</strong><h2>{{ticket.order_code}}</h2><span>{{ticket.customer_name}}</span><ul><li v-for="item in ticket.items" :key="item.name"><span>{{item.qty}} × {{item.name}}</span><b>฿{{Number(item.qty*item.price).toFixed(0)}}</b></li></ul><div class="ticket-total"><span>รวม</span><b>฿{{Number(ticket.total_price).toFixed(0)}}</b></div><img :src="ticket.qr" alt="QR ติดตามคิว"/><p>สแกนเพื่อติดตามลำดับและสถานะคิว</p></div><button class="primary no-print" @click="printTicket">พิมพ์บัตรคิว</button></div><div v-else class="card empty">เลือกเมนูเพื่อสร้างบัตรคิว</div></section>
    <section v-else-if="tab==='menu'" class="menu-grid"><form class="card product-form" @submit.prevent="saveProduct"><h2>{{editingId?'แก้ไขเมนู':'เพิ่มเมนูอาหาร'}}</h2>
      <label>ชื่อเมนู<input v-model.trim="name" maxlength="100" required /></label><div class="two-fields"><label>ราคาขาย<input v-model.number="price" type="number" min="0" step="0.01" required /></label><label>ต้นทุน<input v-model.number="cost" type="number" min="0" step="0.01" required /></label></div>
      <label class="check"><input v-model="tracking" type="checkbox" /> ติดตามจำนวนคงเหลือ</label><label v-if="tracking">จำนวนคงเหลือ<input v-model.number="stock" type="number" min="0" required /></label>
      <button class="primary" :disabled="busy">{{busy?'กำลังบันทึก…':editingId?'บันทึกการแก้ไข':'เพิ่มเมนู'}}</button><button v-if="editingId" type="button" class="secondary" @click="resetForm">ยกเลิกการแก้ไข</button>
    </form><div class="card product-admin-list"><h2>เมนูทั้งหมด</h2><div v-if="products.length===0" class="empty">ยังไม่มีเมนูอาหาร</div><article v-for="product in products" :key="product.id" class="product-admin-row"><img v-if="product.image_url" :src="product.image_url" class="menu-thumb" alt=""/><div @click="edit(product)"><strong>{{product.name}}</strong><small>{{product.is_tracking?`เหลือ ${product.stock}`:'ไม่ติดตามสต็อก'}}</small></div><b>฿{{Number(product.price).toFixed(0)}}</b><label :class="['image-button',{uploading:uploadingId===product.id}]">{{uploadingId===product.id?'กำลังอัปโหลด…':product.image_url?'เปลี่ยนรูป':'เลือกไฟล์รูป'}}<input type="file" accept="image/jpeg,image/png,image/webp" :disabled="uploadingId!==null" @change="uploadImage(product,$event)"/></label></article></div></section>
    <section v-else-if="tab==='report'" class="report-section"><div class="card report-head">
      <PeriodPicker v-model:day="reportDay" :period="period" :label="periodLabel" @period="setPeriod" @move="movePeriod" @change="loadReport" /><SkeletonCards v-if="!report&&busy" :count="1" label="กำลังโหลดรายงาน…" class="metrics-loading" /><div v-if="report" class="metrics"><div><span>ยอดขาย</span><b><RollingNumber :value="report.revenue" :decimals="2" prefix="฿" /></b></div><div><span>ต้นทุน</span><b><RollingNumber :value="report.cost" :decimals="2" prefix="฿" /></b></div><div><span>ค่าใช้จ่าย</span><b><RollingNumber :value="report.expenses_total" :decimals="2" prefix="฿" /></b></div><div class="net"><span>รายรับสุทธิ</span><b><RollingNumber :value="report.net_income" :decimals="2" prefix="฿" /></b></div></div></div>
      <div class="card sales-detail"><div class="sales-detail-head"><div><h2>ยอดขายแยกตามเมนู</h2><small>นับจากออเดอร์ที่ทำเสร็จแล้ว {{report?.completed_orders||0}} ออเดอร์{{report?.voided_orders?` · วอยด์ ${report.voided_orders} บิล`:''}}</small></div><b>รวม ฿{{Number(report?.revenue||0).toFixed(2)}}</b></div><div v-if="!report?.product_sales?.length" class="empty">ช่วงนี้ยังไม่มีรายการขายสำเร็จ</div><div v-else class="sales-table"><div class="sales-row sales-header"><span>เมนู</span><span>ขายแล้ว</span><span>ยอดขาย</span><span>คงเหลือ</span></div><div v-for="item in report.product_sales" :key="item.product_id||item.name" class="sales-row"><strong>{{item.name}}</strong><span>{{item.quantity}} ชิ้น</span><b>฿{{Number(item.sales).toFixed(2)}}</b><span :class="{low:item.is_tracking&&item.stock<=5}">{{item.is_tracking?`${item.stock} ชิ้น`:'ไม่ติดตาม'}}</span></div></div></div>
      <div v-if="report?.days" class="card sales-detail"><div class="sales-detail-head"><div><h2>ยอดแต่ละวัน</h2><small>กดที่วันเพื่อดูบิลของวันนั้น</small></div></div><div v-if="!report.days.length" class="empty">ช่วงนี้ยังไม่มีรายการ</div><div v-else class="sales-table day-table"><div class="sales-row sales-header"><span>วันที่</span><span>ออเดอร์</span><span>ยอดขาย</span><span>สุทธิ</span></div><button v-for="item in report.days" :key="item.day" type="button" class="sales-row day-row" @click="showDay(item.day)"><strong>{{thaiDate(item.day,{weekday:'short',day:'numeric',month:'short'})}} ›</strong><span>{{item.completed_orders}}</span><b>฿{{Number(item.revenue).toFixed(2)}}</b><span :class="{low:item.net_income<0}">{{item.net_income<0?'−':''}}฿{{Math.abs(item.net_income).toFixed(2)}}</span></button></div></div>
      <BillList v-if="report?.bills" :bills="report.bills" :busy="busy" @void="voidBill" />
    </section>
    <section v-else class="report-section">
      <div class="card report-head"><PeriodPicker v-model:day="reportDay" :period="period" :label="periodLabel" @period="setPeriod" @move="movePeriod" @change="loadReport" /><SkeletonCards v-if="!report&&busy" :count="1" label="กำลังโหลดรายการ…" class="metrics-loading" />
        <div v-if="report" class="metrics ledger-metrics"><div><span>รายรับ</span><b><RollingNumber :value="report.revenue" :decimals="2" prefix="฿" /></b></div><div><span>รายจ่าย</span><b><RollingNumber :value="report.cost+report.expenses_total" :decimals="2" prefix="฿" /></b></div><div class="net"><span>คงเหลือสุทธิ</span><b><RollingNumber :value="report.net_income" :decimals="2" prefix="฿" /></b></div></div></div>
      <form class="card ledger-form" @submit.prevent="saveExpense"><h2>{{editingExpense?'แก้ไขรายจ่าย':'บันทึกรายจ่าย'}}</h2><label>วันที่จ่าย<input v-model="expenseDate" type="date" required/></label><label>รายการ<input v-model.trim="expenseDescription" maxlength="200" placeholder="เช่น ค่าแก๊ส" required/></label><label>จำนวนเงิน<input v-model.number="expenseAmount" type="number" min="0.01" step="0.01" required/></label><button class="primary" :disabled="busy">{{busy?'กำลังบันทึก…':editingExpense?'บันทึกการแก้ไข':'บันทึก'}}</button><button v-if="editingExpense" type="button" class="secondary" :disabled="busy" @click="resetExpenseForm">ยกเลิกการแก้ไข</button></form>
      <div class="card"><h2>รายการในช่วงนี้</h2><template v-if="report"><div class="expense-row"><span>ยอดขาย {{report.completed_orders}} ออเดอร์</span><b class="money-in">+฿{{Number(report.revenue).toFixed(2)}}</b></div><div v-if="report.cost" class="expense-row"><span>ต้นทุนอาหารที่ขาย</span><b class="money-out">−฿{{Number(report.cost).toFixed(2)}}</b></div><div v-for="item in report.expenses" :key="item.id" :class="['expense-item',{editing:editingExpense===item.id}]"><div class="expense-row"><span>{{item.description}}<small v-if="report.period!=='day'" class="expense-day">{{thaiDate(item.expense_date,{weekday:'short',day:'numeric',month:'short'})}}</small></span><b class="money-out">−฿{{Number(item.amount).toFixed(2)}}</b></div>
        <div v-if="deletingExpense===item.id" class="expense-actions"><span>ลบรายการนี้ถาวร?</span><button type="button" class="expense-delete sure" :disabled="busy" @click="deleteExpense(item)">{{busy?'กำลังลบ…':'ยืนยันลบ'}}</button><button type="button" :disabled="busy" @click="deletingExpense=''">ไม่ลบ</button></div>
        <div v-else class="expense-actions"><button type="button" :disabled="busy" :aria-label="`แก้ไข ${item.description}`" @click="editExpense(item)">แก้ไข</button><button type="button" class="expense-delete" :disabled="busy" :aria-label="`ลบ ${item.description}`" @click="deletingExpense=item.id">ลบ</button></div></div><div v-if="!report.expenses.length" class="empty">ยังไม่ได้บันทึกรายจ่าย</div></template></div>
      <div v-if="report?.days" class="card sales-detail"><div class="sales-detail-head"><div><h2>รายรับ-รายจ่ายแต่ละวัน</h2><small>กดที่วันเพื่อดูรายการของวันนั้น</small></div></div><div v-if="!report.days.length" class="empty">ช่วงนี้ยังไม่มีรายการ</div><div v-else class="sales-table day-table ledger-days"><div class="sales-row sales-header"><span>วันที่</span><span>รายรับ</span><span>รายจ่าย</span><span>สุทธิ</span></div><button v-for="item in report.days" :key="item.day" type="button" class="sales-row day-row" @click="showDay(item.day)"><strong>{{thaiDate(item.day,{weekday:'short',day:'numeric',month:'short'})}} ›</strong><span class="money-in">฿{{Number(item.revenue).toFixed(2)}}</span><span class="money-out">฿{{(item.cost+item.expenses_total).toFixed(2)}}</span><b :class="{low:item.net_income<0}">{{item.net_income<0?'−':''}}฿{{Math.abs(item.net_income).toFixed(2)}}</b></button></div></div>
    </section>
  </template>
</main>
</template>
