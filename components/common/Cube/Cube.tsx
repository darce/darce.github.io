import React, { useEffect, useRef } from 'react'
import { transformPoints } from '../../../lib/matrixTransformations'
import tokens from '../../../design-tokens/portfolio.tokens.json'
import styles from './Cube.module.scss'

interface CubeProps {
    className?: string
    /** With reduced motion, a decorative cube keeps its first pose. */
    decorative?: boolean
}

interface Angles {
    x: number
    y: number
}

const CORNERS = [
    { x: -0.5, y: -0.5, z: -0.5 },
    { x: 0.5, y: -0.5, z: -0.5 },
    { x: 0.5, y: 0.5, z: -0.5 },
    { x: -0.5, y: 0.5, z: -0.5 },
    { x: -0.5, y: -0.5, z: 0.5 },
    { x: 0.5, y: -0.5, z: 0.5 },
    { x: 0.5, y: 0.5, z: 0.5 },
    { x: -0.5, y: 0.5, z: 0.5 },
]

/** Radians. Seen from above and from the left, like the cube in a textbook. */
const START: Angles = { x: -0.35, y: 0.4 }
const FULL_TURN = Math.PI * 2

const turned = (turnsX: number, turnsY: number): Angles => ({
    x: START.x + turnsX * FULL_TURN,
    y: START.y + turnsY * FULL_TURN,
})

/** A pose returns after each full turn, so it is never more than half a turn away. */
const shortWay = (difference: number) => difference - Math.round(difference / FULL_TURN) * FULL_TURN

// Round CSS coordinates: Node and a browser can differ in the last digits of Math.sin,
// and React would then report that the static HTML does not match.
const px = (value: number) => `${value.toFixed(2)}px`

const project = ({ x, y }: Angles) => transformPoints(CORNERS, x, y, 0, 500, 10)
const initial = project(START)
const initialX = initial.map(point => point.x)
const left = Math.min(...initialX)
const top = Math.min(...initial.map(point => point.y))
const scale = (240 - tokens.spacing.small.$value.value) / (Math.max(...initialX) - left)

// Each coordinate is at most the corner radius, even after rotation.
// The closest possible point gives an upper bound on perspective magnification.
const radius = Math.sqrt(3) / 2
const field = Math.ceil(2 * radius * 500 / (10 - radius) * scale)
const fieldLength = (distance: number) => `${(distance * scale / field * 100).toFixed(4)}cqw`

function pose(angles: Angles, decorative: boolean) {
    const points = project(angles)
    if (decorative) return points.map(({ x, y, z }) => `translate3d(${px(x)}, ${px(y)}, ${px(z)})`)

    return points.map(({ x, y, z }) =>
        `translate3d(${fieldLength(x - left)}, ${fieldLength(y - top)}, ${px(z)})`)
}

const Cube: React.FC<CubeProps> = ({ className, decorative = false }) => {
    const cubeRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        const cube = cubeRef.current
        if (!cube) return

        const squares = Array.from(cube.children) as HTMLElement[]
        const mobileMax = Number.parseInt(getComputedStyle(cube).getPropertyValue('--mobile-max'), 10)
        const isSmallScreen = () => window.innerWidth <= mobileMax
        // A tablet can be wider than a small screen, but it has no mouse.
        const noHover = window.matchMedia('(hover: none)')
        // The header cube follows one input, so a desktop page can scroll without turning it.
        const usesScroll = () => !decorative || isSmallScreen() || noHover.matches
        const usesMouse = () => !noHover.matches && !(decorative && isSmallScreen())
        let mouse = { x: 0, y: 0 }
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
        let current = START
        let target = START
        let frame = 0
        let onScreen = true

        const place = (angles: Angles) => {
            current = angles
            pose(angles, decorative).forEach((transform, index) => { squares[index].style.transform = transform })
        }

        const step = (now: number, previous = now - 16) => {
            const x = shortWay(target.x - current.x)
            const y = shortWay(target.y - current.y)
            if (reducedMotion.matches || Math.max(Math.abs(x), Math.abs(y)) < 0.001) {
                frame = 0
                place(target)
                return
            }
            const share = 1 - Math.exp(-Math.min(now - previous, 50) / 80)
            place({ x: current.x + x * share, y: current.y + y * share })
            frame = requestAnimationFrame(next => step(next, now))
        }

        const follow = (angles: Angles) => {
            if (!Number.isFinite(angles.x + angles.y)) return
            target = angles
            if (!frame) frame = requestAnimationFrame(step)
        }

        const aim = () => {
            const turns = usesScroll() ? 2 * window.scrollY / window.innerHeight : 0
            const { x, y } = usesMouse() ? mouse : { x: 0, y: 0 }
            return turned(turns + x, turns + y)
        }
        const handleScroll = () => {
            if (usesScroll()) follow(aim())
        }
        const handleMouseMove = (event: MouseEvent) => {
            const next = { x: event.clientY / window.innerHeight, y: event.clientX / window.innerWidth }
            if (!usesMouse() || !Number.isFinite(next.x + next.y)) return
            mouse = next
            follow(aim())
        }

        const stop = () => {
            window.removeEventListener('mousemove', handleMouseMove)
            window.removeEventListener('scroll', handleScroll)
            cancelAnimationFrame(frame)
            frame = 0
        }
        const update = () => {
            if (decorative && reducedMotion.matches) {
                stop()
                place(START)
            } else if (!onScreen) {
                stop()
            } else {
                if (usesScroll()) {
                    const angles = aim()
                    if (Number.isFinite(angles.x + angles.y)) target = angles
                    place(target)
                }
                window.addEventListener('mousemove', handleMouseMove, { passive: true })
                window.addEventListener('scroll', handleScroll, { passive: true })
            }
        }

        const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
            onScreen = entries[entries.length - 1].isIntersecting
            update()
        }) : null

        update()
        observer?.observe(cube)
        reducedMotion.addEventListener('change', update)

        return () => {
            stop()
            observer?.disconnect()
            reducedMotion.removeEventListener('change', update)
        }
    }, [decorative])

    return (
        <div className={`${styles.cube} ${className || ''}`} ref={cubeRef} style={decorative ? undefined : { maxWidth: field }}>
            {pose(START, decorative).map((transform, index) => (
                <div key={index} className={styles.vertex} style={{ transform }} data-vertex-id={index}></div>
            ))}
        </div>
    )
}

export default Cube
