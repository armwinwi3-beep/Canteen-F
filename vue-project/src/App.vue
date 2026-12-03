<script setup lang="ts">
import { defineAsyncComponent } from 'vue'
import CustomerApp from './CustomerApp.vue'
// Staff pages are loaded only when opened, so customers download less JavaScript.
const AdminApp = defineAsyncComponent(() => import('./AdminApp.vue'))
const MerchantApp = defineAsyncComponent(() => import('./MerchantApp.vue'))
const TrackApp = defineAsyncComponent(() => import('./TrackApp.vue'))
const isAdmin = window.location.pathname.startsWith('/admin')
const isMerchant = window.location.pathname.startsWith('/merchant')
const isTracking = window.location.pathname.startsWith('/track/')
</script>

<template><AdminApp v-if="isAdmin" /><MerchantApp v-else-if="isMerchant" /><TrackApp v-else-if="isTracking" /><CustomerApp v-else /></template>
