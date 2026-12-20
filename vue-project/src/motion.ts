import { nextTick, onUnmounted, ref, watch } from 'vue'

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Runs a screen change as a shared element transition where the browser supports it. Resolves once the change is applied. */
export async function withViewTransition(update: () => void) {
  if (!document.startViewTransition || prefersReducedMotion()) { update(); return }
  const transition = document.startViewTransition(async () => { update(); await nextTick() })
  // Skipped transitions (hidden tab, quick second tap) reject; the update itself still ran.
  transition.ready.catch(() => {})
  await transition.updateCallbackDone
}

/** A dot travels from the tapped button to the cart, dipping back first, then the cart count squashes. */
export function flyToCart(from: HTMLElement, bar: HTMLElement | null) {
  const target = bar?.querySelector<HTMLElement>('.cart-count')
  if (!target || prefersReducedMotion()) return
  const start = from.getBoundingClientRect(), end = target.getBoundingClientRect()
  const x = start.left + start.width / 2, y = start.top + start.height / 2
  const dx = end.left + 20 - x, dy = end.top + end.height / 2 - y
  const dot = document.createElement('i')
  dot.className = 'fly-dot'
  dot.style.left = `${x - 8}px`
  dot.style.top = `${y - 8}px`
  document.body.append(dot)
  const flight = dot.animate([
    { transform: 'translate(0,0) scale(1)', easing: 'ease-out' },
    { transform: `translate(${-dx * 0.04}px,-14px) scale(1.25)`, offset: 0.25, easing: 'ease-in' },
    { transform: `translate(${dx}px,${dy}px) scale(.5)` },
  ], { duration: 360 })
  flight.onfinish = () => {
    dot.remove()
    target.animate([
      { transform: 'scale(1,1)' }, { transform: 'scale(1.1,.82)' },
      { transform: 'scale(.96,1.08)' }, { transform: 'scale(1,1)' },
    ], { duration: 260, easing: 'ease-out' })
  }
  flight.oncancel = () => dot.remove()
}

/**
 * Orders are replaced silently every 8 seconds, so a change is easy to miss.
 * Marks ids that are new or whose status changed for a few seconds. The first load is the baseline.
 */
export function useChangeHighlight(source: () => { id: string; status: string }[]) {
  const changed = ref<Record<string, 'new' | 'status'>>({})
  const timers = new Set<number>()
  let known: Map<string, string> | null = null
  watch(source, list => {
    if (known) for (const { id, status } of list) {
      const before = known.get(id)
      if (before === status) continue
      changed.value[id] = before === undefined ? 'new' : 'status'
      const timer = window.setTimeout(() => { delete changed.value[id]; timers.delete(timer) }, 4000)
      timers.add(timer)
    }
    known = new Map(list.map(({ id, status }) => [id, status]))
  }, { flush: 'sync' })
  onUnmounted(() => timers.forEach(timer => window.clearTimeout(timer)))
  return { changed, reset: () => { known = null; changed.value = {} } }
}
