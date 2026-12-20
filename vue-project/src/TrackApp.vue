<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import RollingNumber from './components/RollingNumber.vue'
import SkeletonCards from './components/SkeletonCards.vue'

type TrackItem = { id:string; name:string; qty:number; price:number }
type TrackedOrder = { order_code:string; store_name:string; total_price:number; status:string; created_at:string; position:number|null; queue_ahead:number; active_queue:number; items:TrackItem[] }

const apiUrl=import.meta.env.VITE_API_URL?.replace(/\/$/,'')
const order=ref<TrackedOrder|null>(null),error=ref(''),busy=ref(true)
const orderId=window.location.pathname.split('/').filter(Boolean).at(-1)||''
const statusText:Record<string,string>={pending:'รอร้านรับออเดอร์',cooking:'ร้านกำลังทำอาหาร',completed:'อาหารเสร็จแล้ว มารับได้เลย',cancelled:'ออเดอร์ถูกยกเลิก',failed:'ออเดอร์ล้มเหลว (ค้างเกิน 24 ชม.)',voided:'ร้านยกเลิกบิลนี้แล้ว'}
const active=computed(()=>order.value?.status==='pending'||order.value?.status==='cooking')
let timer:number|undefined

async function load(){
  try{const response=await fetch(`${apiUrl}/customer/public/orders/${encodeURIComponent(orderId)}`,{cache:'no-store'});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.detail||'ไม่พบคิวนี้');order.value=data.order;error.value=''}
  catch(e){error.value=e instanceof Error?e.message:'โหลดสถานะคิวไม่สำเร็จ'}finally{busy.value=false}
}
onMounted(()=>{load();timer=window.setInterval(load,8000)})
onUnmounted(()=>{if(timer)window.clearInterval(timer)})
</script>

<template><main class="track-page"><header class="track-brand"><strong>CANTEEN</strong><span>ติดตามคิวอาหาร</span></header><section class="track-card card">
  <SkeletonCards v-if="busy" :count="2" label="กำลังโหลดสถานะคิว…" /><template v-else-if="order"><span class="eyebrow">{{order.store_name}}</span><h1>{{order.order_code}}</h1><div role="status"><div :key="order.status" :class="['track-status',order.status]"><svg v-if="order.status==='completed'" viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="34"/><path d="M21 37.5 32 48l20-23"/></svg>{{statusText[order.status]||order.status}}</div></div>
  <div v-if="active" class="queue-position"><span>ลำดับคิวของคุณ</span><b><RollingNumber v-if="order.position!==null" :value="order.position" /></b><small>มีอีก {{order.queue_ahead}} คิวก่อนหน้า · ทั้งหมด {{order.active_queue}} คิว</small></div>
  <ul class="track-items"><li v-for="item in order.items" :key="item.id"><span>{{item.qty}} × {{item.name}}</span><b>฿{{Number(item.qty*item.price).toFixed(0)}}</b></li></ul><div class="track-total"><span>รวม</span><b>฿{{Number(order.total_price).toFixed(0)}}</b></div><small class="auto-refresh">สถานะอัปเดตอัตโนมัติทุก 8 วินาที</small></template>
  <template v-else><p class="error">{{error}}</p><button class="primary" @click="busy=true;load()">ลองอีกครั้ง</button></template>
</section></main></template>
