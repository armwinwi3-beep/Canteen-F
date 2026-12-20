<script setup lang="ts">
import { computed } from 'vue'
const props = withDefaults(defineProps<{ value: number; decimals?: number; prefix?: string }>(), { decimals: 0, prefix: '' })
const text = computed(() => props.prefix + Number(props.value).toFixed(props.decimals))
// Keyed from the right, so units stay units when the number gains a digit.
const chars = computed(() => [...text.value].map((char, index, all) => ({ char, key: all.length - index, digit: /\d/.test(char) })))
</script>

<template>
  <span class="roll"><span class="sr-only">{{ text }}</span><span aria-hidden="true"><template v-for="c in chars" :key="c.key"><span v-if="c.digit" class="roll-digit"><span class="roll-space">0</span><span class="roll-strip" :style="{ transform: `translateY(${-Number(c.char) * 10}%)` }"><span v-for="n in 10" :key="n">{{ n - 1 }}</span></span></span><span v-else>{{ c.char }}</span></template></span></span>
</template>

<style>
/* Doubled class: page styles such as ".metrics span" must not restyle the digits. */
.roll.roll, .roll.roll span { font-size:inherit; color:inherit; letter-spacing:inherit }
.roll { position:relative; white-space:nowrap }
.roll-digit { position:relative; display:inline-block; clip-path:inset(0) }
.roll-space { visibility:hidden }
.roll-strip { position:absolute; inset:0 0 auto; transition:transform .45s cubic-bezier(.2,.9,.25,1) }
.roll-strip > span { display:block }
</style>
