<script setup lang="ts">
import AdminApp from './AdminApp.vue'
import CustomerApp from './CustomerApp.vue'
import MerchantApp from './MerchantApp.vue'
import TrackApp from './TrackApp.vue'
const isAdmin = window.location.pathname.startsWith('/admin')
const isMerchant = window.location.pathname.startsWith('/merchant')
const isTracking = window.location.pathname.startsWith('/track/')
</script>

<template><AdminApp v-if="isAdmin" /><MerchantApp v-else-if="isMerchant" /><TrackApp v-else-if="isTracking" /><CustomerApp v-else /></template>
