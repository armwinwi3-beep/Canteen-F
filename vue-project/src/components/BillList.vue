<script setup lang="ts">
import { computed, ref, watch } from 'vue'

type Bill = { id: string; order_code: string; customer_name: string | null; total_price: number; status: string; created_at: string; void_reason: string | null; items: { name: string; qty: number; price: number }[] }
const props = defineProps<{ bills: Bill[]; busy: boolean }>()
const emit = defineEmits<{ void: [payload: { id: string; code: string; reason: string; restock: boolean }] }>()

const REASONS = ['กดผิด', 'ลูกค้าคืนสินค้า', 'ทดสอบระบบ']
const OTHER = 'อื่นๆ'
const openId = ref(''), choice = ref(''), otherReason = ref(''), restock = ref(true)
const reason = computed(() => choice.value === OTHER ? otherReason.value.trim() : choice.value)

function start(bill: Bill) { openId.value = bill.id; choice.value = ''; otherReason.value = ''; restock.value = true }
function confirmVoid(bill: Bill) { if (reason.value) emit('void', { id: bill.id, code: bill.order_code, reason: reason.value, restock: restock.value }) }
// Close the form once its bill has been voided or another day is shown.
watch(() => props.bills, bills => { if (!bills.some(bill => bill.id === openId.value && bill.status === 'completed')) openId.value = '' })
const time = (value: string) => new Date(value).toLocaleTimeString('th-TH', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit' })
</script>

<template>
  <div class="card bill-list">
    <h2>บิลที่ทำเสร็จแล้ว</h2>
    <small>วอยด์บิลที่กดผิดหรือบิลทดสอบได้ บิลที่วอยด์แล้วจะไม่นับเป็นยอดขาย</small>
    <div v-if="bills.length === 0" class="empty">วันที่เลือกยังไม่มีบิล</div>
    <article v-for="bill in bills" :key="bill.id" :class="['bill', { voided: bill.status === 'voided' }]">
      <div class="bill-row">
        <div class="bill-info">
          <strong>{{ bill.order_code }} <em v-if="bill.status === 'voided'">วอยด์แล้ว</em></strong>
          <small>{{ time(bill.created_at) }} · {{ bill.customer_name || 'ลูกค้า' }}</small>
          <small>{{ bill.items.map(item => `${item.qty} × ${item.name}`).join(', ') }}</small>
          <small v-if="bill.void_reason">เหตุผล: {{ bill.void_reason }}</small>
        </div>
        <b>฿{{ Number(bill.total_price).toFixed(2) }}</b>
        <button v-if="bill.status === 'completed' && openId !== bill.id" type="button" class="void-button" :disabled="busy" :aria-label="`วอยด์บิล ${bill.order_code}`" @click="start(bill)">วอยด์</button>
      </div>
      <form v-if="openId === bill.id" class="void-form" @submit.prevent="confirmVoid(bill)">
        <fieldset>
          <legend>เหตุผลที่วอยด์</legend>
          <label v-for="option in [...REASONS, OTHER]" :key="option" class="reason"><input v-model="choice" type="radio" :name="`reason-${bill.id}`" :value="option" required /> {{ option }}</label>
        </fieldset>
        <label v-if="choice === OTHER">ระบุเหตุผล<input v-model="otherReason" maxlength="200" required /></label>
        <label class="check"><input v-model="restock" type="checkbox" /> คืนจำนวนเข้าสต็อก (เฉพาะเมนูที่ติดตามสต็อก)</label>
        <p>วอยด์แล้วย้อนกลับไม่ได้</p>
        <div class="void-actions"><button type="submit" class="void-confirm" :disabled="busy || !reason">{{ busy ? 'กำลังบันทึก…' : `ยืนยันวอยด์ ฿${Number(bill.total_price).toFixed(2)}` }}</button><button type="button" class="secondary" :disabled="busy" @click="openId = ''">ไม่วอยด์</button></div>
      </form>
    </article>
  </div>
</template>

<style scoped>
.bill-list { grid-column: 1 / -1 }
.bill-list h2 { margin: 0 }
.bill-list small { color: #66736b }
.bill { border-top: 1px solid #edf0eb; padding: 14px 0 }
.bill-list > small { display: block; margin-bottom: 14px }
.bill-row { display: flex; align-items: center; gap: 12px }
.bill-info { display: grid; flex: 1; min-width: 0; overflow-wrap: anywhere }
.bill em { font-style: normal; font-size: 12px; font-weight: 600; padding: 3px 9px; border-radius: 20px; background: #fee9e6; color: #a03224 }
.voided .bill-row > b { text-decoration: line-through; color: #66736b }
.void-button, .void-confirm { border: 0; border-radius: 11px; min-height: 44px; padding: 10px 16px; background: #fee9e6; color: #a03224; font: inherit; cursor: pointer }
.void-confirm { background: #a03224; color: white }
.void-button:disabled, .void-confirm:disabled { opacity: .5; cursor: not-allowed }
.void-form { display: grid; gap: 14px; margin-top: 12px; padding: 16px; border-radius: 14px; background: #f8f9f5 }
.void-form p { margin: 0; font-size: 14px; color: #a03224 }
fieldset { display: flex; flex-wrap: wrap; gap: 4px 18px; margin: 0; padding: 0; border: 0 }
legend { margin-bottom: 4px; font-weight: 600 }
.reason, .check { display: flex; align-items: center; gap: 8px; min-height: 44px; cursor: pointer }
.reason input, .check input { width: auto; flex: none }
.void-actions { display: flex; flex-wrap: wrap; gap: 8px }
</style>
