import { useEffect, useRef } from 'react'
import { useRouter } from 'next/router'

const SWIPE_THRESHOLD = 80
const SWIPE_MAX_Y = 100

interface UseSwipeNavOptions {
    prev: string | null
    next: string | null
}

const scrollsSideways = (target: EventTarget | null) => {
    for (let element = target instanceof Element ? target : null; element; element = element.parentElement) {
        if (element.scrollWidth > element.clientWidth && /auto|scroll/.test(getComputedStyle(element).overflowX)) return true
    }
    return false
}

/** Swipe right for the previous page or left for the next page. */
export function useSwipeNav({ prev, next }: UseSwipeNavOptions) {
    const router = useRouter()
    const tracking = useRef(false)
    const startX = useRef(0)
    const startY = useRef(0)

    useEffect(() => {
        if (!prev && !next) return

        const onTouchStart = (e: TouchEvent) => {
            tracking.current = e.touches.length === 1 &&
                (window.visualViewport?.scale ?? 1) <= 1.01 &&
                !scrollsSideways(e.target)
            if (!tracking.current) return
            startX.current = e.touches[0].clientX
            startY.current = e.touches[0].clientY
        }

        const onTouchEnd = (e: TouchEvent) => {
            if (!tracking.current) return
            tracking.current = false
            const dx = e.changedTouches[0].clientX - startX.current
            const dy = Math.abs(e.changedTouches[0].clientY - startY.current)

            // Ignore vertical scrolls
            if (dy > SWIPE_MAX_Y) return

            if (dx > SWIPE_THRESHOLD && prev) {
                router.push(prev)
            } else if (dx < -SWIPE_THRESHOLD && next) {
                router.push(next)
            }
        }

        document.addEventListener('touchstart', onTouchStart, { passive: true })
        document.addEventListener('touchend', onTouchEnd, { passive: true })

        return () => {
            document.removeEventListener('touchstart', onTouchStart)
            document.removeEventListener('touchend', onTouchEnd)
        }
    }, [prev, next, router])
}
