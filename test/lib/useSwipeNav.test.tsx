import { fireEvent, render, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useSwipeNav } from '../../lib/useSwipeNav'
import { router } from '../support/router'

afterEach(() => {
    router.push.mockClear()
    vi.unstubAllGlobals()
})

it('opens a sibling only when one finger swipes outside a horizontal scroll area at normal scale', () => {
    renderHook(() => useSwipeNav({ prev: '/previous', next: '/next' }))
    const { getByText } = render(<>
        <p>Plain text</p>
        <pre style={{ overflowX: 'auto' }}><code>Code</code></pre>
    </>)
    const plain = getByText('Plain text')
    const code = getByText('Code')
    const block = code.parentElement!
    Object.defineProperties(block, {
        scrollWidth: { value: 600 },
        clientWidth: { value: 300 },
    })

    const swipe = (target: Element, dx: number, secondFinger = false) => {
        const start = { clientX: 150, clientY: 50 }
        fireEvent.touchStart(target, { touches: [start] })
        if (secondFinger) {
            const second = { clientX: 260, clientY: 50 }
            fireEvent.touchStart(target, { touches: [start, second] })
            fireEvent.touchEnd(target, { touches: [start], changedTouches: [second] })
        }
        fireEvent.touchEnd(target, { changedTouches: [{ clientX: 150 + dx, clientY: 50 }] })
    }

    swipe(code, -100)
    swipe(plain, -100, true)
    vi.stubGlobal('visualViewport', { scale: 2 })
    swipe(plain, -100)
    expect(router.push).not.toHaveBeenCalled()

    vi.unstubAllGlobals()
    swipe(plain, -100)
    swipe(plain, 100)
    block.style.overflowX = ''
    swipe(block, -100)
    expect(router.push.mock.calls).toEqual([['/next'], ['/previous'], ['/next']])
})
