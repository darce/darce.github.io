import { Profiler } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Cube from '../../components/common/Cube/Cube'
import tokens from '../../design-tokens/portfolio.tokens.json'
import { transformPoints } from '../../lib/matrixTransformations'

const FIRST_POSE = { x: -0.35, y: 0.4 }
const CORNERS = [-0.5, 0.5].flatMap(z => [
    { x: -0.5, y: -0.5, z }, { x: 0.5, y: -0.5, z }, { x: 0.5, y: 0.5, z }, { x: -0.5, y: 0.5, z },
])
const SQUARE_SIZE = tokens.spacing.small.$value.value
const MOBILE_END = tokens.breakpoint['mobile-end'].$value.value

/** Where the squares belong after a number of full turns from the first pose. */
const projected = (turnsX: number, turnsY: number) => transformPoints(
    CORNERS, FIRST_POSE.x + turnsX * Math.PI * 2, FIRST_POSE.y + turnsY * Math.PI * 2, 0, 500, 10,
)

const headerPose = (x: number, y: number) => projected(x, y)
    .map(({ x, y, z }) => [x, y, z].map(value => Number(value.toFixed(2))))

// Compare the article's percentages in units of the original projection.
const start = projected(0, 0)
const left = Math.min(...start.map(point => point.x))
const top = Math.min(...start.map(point => point.y))
const scale = (240 - SQUARE_SIZE) / (Math.max(...start.map(point => point.x)) - left)
const poseAfter = (x: number, y: number) => projected(x, y)
    .map(point => [point.x - left, point.y - top].map(value => expect.closeTo(value, 3)))

const center = (points: number[][]) => [0, 1].map(axis =>
    points.reduce((sum, point) => sum + point[axis], 0) * scale / points.length,
)

const squares = (root: ParentNode) => Array.from(root.querySelectorAll<HTMLElement>('[data-vertex-id]'))
const positions = (root: ParentNode) => squares(root).map(square => {
    const point = square.style.transform.replace('translate3d(', '').split(',').map(Number.parseFloat)
    if (!square.style.transform.includes('cqw')) return point
    const field = Number.parseFloat(square.parentElement!.style.maxWidth)
    return point.slice(0, 2).map(value => value * field / 100 / scale)
})
const distance = ([x1, y1]: number[], [x2, y2]: number[]) => Math.hypot(x1 - x2, y1 - y2)

const moveMouse = (turnsX: number, turnsY: number) =>
    fireEvent.mouseMove(window, { clientX: turnsY * window.innerWidth, clientY: turnsX * window.innerHeight })
const pendingFrames = () => vi.getTimerCount()
const settle = () => vi.advanceTimersByTime(1000)

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'
const NO_HOVER = '(hover: none)'

/** Answers each media query by itself. A query that the test does not name does not match. */
const answerMedia = (answers: Record<string, boolean>) => {
    const queries = new Map<string, EventTarget & { matches: boolean }>()
    const ask = (text: string) => {
        if (!queries.has(text)) queries.set(text, Object.assign(new EventTarget(), { matches: answers[text] ?? false }))
        return queries.get(text)!
    }
    vi.mocked(window.matchMedia).mockImplementation(text => ask(text) as unknown as MediaQueryList)
    return ask
}

/** The system setting for reduced motion, which can change while the page is open. */
const reduceMotion = (matches: boolean) => {
    const query = answerMedia({ [REDUCED_MOTION]: matches })(REDUCED_MOTION)
    return {
        query,
        change: (next: boolean) => {
            query.matches = next
            query.dispatchEvent(new Event('change'))
        },
    }
}

describe('Cube', () => {
    beforeEach(() => { vi.useFakeTimers() })
    afterEach(() => { vi.unstubAllGlobals() })

    it('is in the static HTML as eight squares that stand clear of each other', () => {
        const page = document.createElement('div')
        page.innerHTML = renderToStaticMarkup(<Cube decorative />)

        expect(squares(page).map(square => square.dataset.vertexId)).toEqual(['0', '1', '2', '3', '4', '5', '6', '7'])
        for (const square of squares(page)) {
            expect(square.getAttribute('style')).toMatch(/translate3d\(-?\d+(\.\d{1,2})?px, -?\d+(\.\d{1,2})?px, -?\d+(\.\d{1,2})?px\)/)
        }
        const corners = positions(page)
        expect(corners).toEqual(headerPose(0, 0))
        corners.forEach((corner, index) => corners.slice(index + 1).forEach(other => {
            expect(distance(corner, other)).toBeGreaterThan(2 * SQUARE_SIZE)
        }))
    })

    it('aligns the article cube at rest and keeps its center and field fixed as it turns', () => {
        const { container } = render(<Cube />)
        const field = container.firstElementChild as HTMLElement
        const width = Number.parseFloat(field.style.maxWidth)
        const points = positions(container)
        const origin = center(points)
        expect(Math.min(...points.map(([x]) => x))).toBe(0)
        expect(Math.min(...points.map(([, y]) => y))).toBe(0)
        expect(Math.max(...points.map(([x]) => x)) * scale + SQUARE_SIZE).toBeCloseTo(240)
        for (let i = 1; i <= 12; i++) {
            moveMouse(i / 12, i / 7)
            settle()
            expect(Number.parseFloat(field.style.maxWidth)).toBe(width)
            // Opposite corners cancel the linear terms. Perspective and
            // coordinate rounding shift the mean by less than 0.063px per axis.
            center(positions(container)).forEach((value, axis) => {
                expect(Math.abs(value - origin[axis])).toBeLessThan(0.063)
            })
        }
    })

    it('follows the mouse, comes to rest at the target, and is not rendered again for it', () => {
        const commits = vi.fn()
        const cube = (className: string) => <Profiler id="cube" onRender={commits}><Cube className={className} /></Profiler>
        const { container, rerender } = render(cube('first'))
        expect(pendingFrames()).toBe(0)

        moveMouse(1 / 8, 1 / 4)
        vi.advanceTimersToNextFrame()
        expect(positions(container)).not.toEqual(poseAfter(0, 0))
        expect(positions(container)).not.toEqual(poseAfter(1 / 8, 1 / 4))

        settle()
        expect(positions(container)).toEqual(poseAfter(1 / 8, 1 / 4))
        expect(pendingFrames()).toBe(0)
        expect(commits).toHaveBeenCalledTimes(1)

        rerender(cube('second'))
        expect(commits).toHaveBeenCalledTimes(2)
        expect(positions(container)).toEqual(poseAfter(1 / 8, 1 / 4))
    })

    it('goes the short way round', () => {
        const { container } = render(<Cube />)
        const start = positions(container)
        // The far edge of the window is a full turn, which is almost the first pose again.
        moveMouse(0, 0.999)
        for (let frame = 0; frame < 60; frame++) {
            vi.advanceTimersToNextFrame()
            positions(container).forEach((corner, index) => expect(distance(corner, start[index])).toBeLessThan(1))
        }
        expect(positions(container)).toEqual(poseAfter(0, 0.999))
    })

    it('turns only the article cube when a reader scrolls in a wide window with a mouse', () => {
        vi.stubGlobal('innerWidth', MOBILE_END + 1)
        const article = render(<Cube />)
        const header = render(<Cube decorative />)
        vi.stubGlobal('scrollY', window.innerHeight / 16)
        fireEvent.scroll(window)
        settle()
        expect(positions(article.container)).toEqual(poseAfter(1 / 8, 1 / 8))
        expect(positions(header.container)).toEqual(headerPose(0, 0))
    })

    it.each(['mouse', 'scroll'])('adds both turns in the article with the %s first', first => {
        vi.stubGlobal('innerWidth', MOBILE_END + 1)
        const { container } = render(<Cube />)
        const mouse = () => moveMouse(1 / 8, 1 / 4)
        const scroll = () => {
            vi.stubGlobal('scrollY', window.innerHeight / 16)
            fireEvent.scroll(window)
        }
        for (const input of first === 'mouse' ? [mouse, scroll] : [scroll, mouse]) {
            input()
            settle()
        }
        expect(positions(container)).toEqual(poseAfter(1 / 4, 3 / 8))
    })

    it('turns with scrolling on a small screen, and opens in the pose of the scroll position', () => {
        const style = document.createElement('style')
        style.textContent = `div { --mobile-max: ${MOBILE_END}px }`
        document.head.append(style)
        vi.stubGlobal('innerWidth', MOBILE_END)
        vi.stubGlobal('scrollY', window.innerHeight / 16)

        const { container } = render(<Cube decorative />)
        expect(positions(container)).toEqual(headerPose(1 / 8, 1 / 8))
        moveMouse(1 / 4, 1 / 4)
        expect(pendingFrames()).toBe(0)

        vi.stubGlobal('scrollY', window.innerHeight / 8)
        fireEvent.scroll(window)
        settle()
        expect(positions(container)).toEqual(headerPose(1 / 4, 1 / 4))

        vi.stubGlobal('innerWidth', MOBILE_END + 1)
        fireEvent.scroll(window)
        expect(pendingFrames()).toBe(0)
        style.remove()
    })

    it('turns with scrolling, and not with the mouse, in a wide window without hover', () => {
        answerMedia({ [NO_HOVER]: true })
        const { container } = render(<Cube />)
        moveMouse(1 / 4, 1 / 4)
        settle()
        expect(positions(container)).toEqual(poseAfter(0, 0))

        vi.stubGlobal('scrollY', window.innerHeight / 16)
        fireEvent.scroll(window)
        settle()
        expect(positions(container)).toEqual(poseAfter(1 / 8, 1 / 8))
    })

    it('ignores an angle that is not a number, and follows the next valid event', () => {
        const mouse = render(<Cube />)
        fireEvent(window, new Event('mousemove'))
        settle()
        expect(pendingFrames()).toBe(0)
        moveMouse(1 / 8, 1 / 4)
        settle()
        expect(positions(mouse.container)).toEqual(poseAfter(1 / 8, 1 / 4))
        mouse.unmount()

        // Without a height, a scroll position has no angle, also when the cube first appears.
        const height = window.innerHeight
        answerMedia({ [NO_HOVER]: true })
        vi.stubGlobal('scrollY', 0)
        vi.stubGlobal('innerHeight', 0)
        const scroll = render(<Cube />)
        expect(positions(scroll.container)).toEqual(poseAfter(0, 0))
        fireEvent.scroll(window)
        settle()
        expect(pendingFrames()).toBe(0)

        vi.stubGlobal('innerHeight', height)
        vi.stubGlobal('scrollY', height / 16)
        fireEvent.scroll(window)
        settle()
        expect(positions(scroll.container)).toEqual(poseAfter(1 / 8, 1 / 8))
        expect(pendingFrames()).toBe(0)
    })

    it('with reduced motion, stands still as decoration and reaches the target in one step as content', () => {
        reduceMotion(true)
        const decoration = render(<Cube decorative />)
        const content = render(<Cube />)

        moveMouse(1 / 8, 1 / 4)
        expect(pendingFrames()).toBe(1)
        vi.advanceTimersToNextFrame()
        expect(positions(decoration.container)).toEqual(headerPose(0, 0))
        expect(positions(content.container)).toEqual(poseAfter(1 / 8, 1 / 4))
        expect(pendingFrames()).toBe(0)
    })

    it('obeys a change of the motion setting while the page is open', () => {
        const setting = reduceMotion(false)
        const { container } = render(<Cube decorative />)
        moveMouse(1 / 8, 1 / 4)
        settle()

        setting.change(true)
        expect(positions(container)).toEqual(headerPose(0, 0))
        moveMouse(1 / 8, 1 / 4)
        expect(pendingFrames()).toBe(0)

        setting.change(false)
        moveMouse(1 / 8, 1 / 4)
        settle()
        expect(positions(container)).toEqual(headerPose(1 / 8, 1 / 4))
    })

    it('does not lose a move that is on its way when the motion setting changes', () => {
        const setting = reduceMotion(false)
        const { container } = render(<Cube />)
        // A browser reports the change just before the frame that the move asked for.
        moveMouse(1 / 8, 1 / 4)
        setting.change(true)
        vi.advanceTimersToNextFrame()
        expect(positions(container)).toEqual(poseAfter(1 / 8, 1 / 4))
    })

    it('rests while it is off screen', () => {
        let report!: (isIntersecting: boolean) => void
        const disconnect = vi.fn()
        vi.stubGlobal('IntersectionObserver', class {
            constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
                report = isIntersecting => callback([{ isIntersecting }])
            }
            observe() {}
            disconnect = disconnect
        })
        const { container, unmount } = render(<Cube />)
        moveMouse(1 / 8, 1 / 4)
        report(true)
        expect(pendingFrames()).toBe(1)

        report(false)
        expect(pendingFrames()).toBe(0)
        moveMouse(1 / 4, 1 / 8)
        expect(pendingFrames()).toBe(0)

        report(true)
        moveMouse(1 / 4, 1 / 8)
        settle()
        expect(positions(container)).toEqual(poseAfter(1 / 4, 1 / 8))
        unmount()
        expect(disconnect).toHaveBeenCalledOnce()
    })

    it('leaves no listener and no frame behind', () => {
        const { query } = reduceMotion(false)
        const targets = [window, query].map(target => ({
            added: vi.spyOn(target, 'addEventListener'), removed: vi.spyOn(target, 'removeEventListener'),
        }))
        const { unmount } = render(<Cube />)
        moveMouse(1 / 8, 1 / 4)
        expect(pendingFrames()).toBe(1)

        unmount()
        expect(pendingFrames()).toBe(0)
        for (const { added, removed } of targets) {
            expect(added).toHaveBeenCalled()
            for (const [type, listener] of added.mock.calls) expect(removed).toHaveBeenCalledWith(type, listener)
        }
    })
})
