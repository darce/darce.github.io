import { createRequire } from 'node:module'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ArticleVideo from '../../components/features/ProjectDetails/ArticleVideo'

const clip = <ArticleVideo src="menu-clip" alt="A menu opens." caption="The menu under keyboard control." width={640} height={446} />

const video = () => document.querySelector('video')!

let play: ReturnType<typeof vi.fn>
let pause: ReturnType<typeof vi.fn>

beforeEach(() => {
    // The unit test environment does not play media.
    play = vi.fn(() => Promise.resolve())
    pause = vi.fn()
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play as () => Promise<void>)
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(pause as () => void)
})

function watchVisibility() {
    let report: IntersectionObserverCallback = () => {}
    let watching = false
    vi.stubGlobal('IntersectionObserver', class {
        constructor(callback: IntersectionObserverCallback) { report = callback }
        observe() { watching = true }
        disconnect() { watching = false }
    })
    return (intersectionRatio: number) => act(async () => {
        if (watching) report([{ intersectionRatio, isIntersecting: intersectionRatio > 0 } as IntersectionObserverEntry], {} as IntersectionObserver)
    })
}

describe('ArticleVideo', () => {
    beforeEach(() => { vi.unstubAllGlobals() })

    it('keeps the clip, button and caption in document order in the grid', () => {
        const sass = createRequire(import.meta.url)('sass') as typeof import('sass')
        const { css } = sass.compile('components/features/ProjectDetails/ArticleVideo.module.scss', {
            logger: sass.Logger.silent,
        })
        expect(css).not.toMatch(/\b(?:grid-area|grid-row|order)\s*:/)
    })

    it('is a complete figure with the controls of the browser before JavaScript runs', () => {
        const holder = document.createElement('div')
        holder.innerHTML = renderToStaticMarkup(clip)
        const element = holder.querySelector('video')!
        for (const name of ['controls', 'muted', 'playsinline']) expect(element.hasAttribute(name), name).toBe(true)
        for (const name of ['autoplay', 'loop']) expect(element.hasAttribute(name), name).toBe(false)
        expect(element.getAttribute('preload')).toBe('none')
        expect(element.getAttribute('poster')).toBe('/images/menu-clip-poster.webp')
        expect(element.getAttribute('aria-label')).toBe('A menu opens.')
        expect([...element.querySelectorAll('source')].map(source => [source.getAttribute('src'), source.type])).toEqual([
            ['/images/menu-clip.webm', 'video/webm'],
            ['/images/menu-clip.mp4', 'video/mp4'],
        ])
        const caption = holder.querySelector('figure > figcaption')
        expect(element.nextElementSibling).toBe(holder.querySelector('button'))
        expect(caption?.previousElementSibling).toBe(holder.querySelector('button'))
        expect(caption).toBe(holder.querySelector('figure')?.lastElementChild)
        expect(caption?.textContent).toBe('The menu under keyboard control.')
        expect(holder.querySelector('button')?.className).toMatch(/waiting/)
    })

    it('replaces the controls with its own button, also without an IntersectionObserver', () => {
        render(clip)
        expect(video().controls).toBe(false)
        expect(screen.getByRole('button', { name: 'Play clip: A menu opens.' }).className).not.toMatch(/waiting/)
        expect(play).not.toHaveBeenCalled()
    })

    it('starts one time by itself, when half of it is visible', async () => {
        const show = watchVisibility()
        render(clip)
        await show(0.3)
        expect(play).not.toHaveBeenCalled()
        await show(0.5)
        expect(play).toHaveBeenCalledTimes(1)
        await show(0)
        await show(1)
        expect(play).toHaveBeenCalledTimes(1)
    })

    it('does not start by itself after the visitor started and paused it', async () => {
        const show = watchVisibility()
        render(clip)
        fireEvent.click(screen.getByRole('button'))
        expect(play).toHaveBeenCalledTimes(1)
        fireEvent.play(video())
        fireEvent.pause(video())
        await show(1)
        expect(play).toHaveBeenCalledTimes(1)
    })

    it('never starts by itself with reduced motion, but its button works', async () => {
        const show = watchVisibility()
        vi.mocked(window.matchMedia).mockImplementation(query => ({ matches: query === '(prefers-reduced-motion: reduce)' }) as MediaQueryList)
        render(clip)
        await show(1)
        expect(play).not.toHaveBeenCalled()
        fireEvent.click(screen.getByRole('button'))
        expect(play).toHaveBeenCalledTimes(1)
    })

    it('checks reduced motion again when the clip comes into view', async () => {
        const show = watchVisibility()
        const motion = { matches: false }
        vi.mocked(window.matchMedia).mockReturnValue(motion as MediaQueryList)
        render(clip)
        motion.matches = true
        await show(1)
        expect(play).not.toHaveBeenCalled()
        motion.matches = false
        await show(0)
        await show(1)
        expect(play).toHaveBeenCalledTimes(1)
    })

    it('hides the button only after the last source fails', () => {
        render(clip)
        const button = screen.getByRole('button')
        const [first, last] = video().querySelectorAll('source')
        fireEvent.error(first)
        expect(button.className).not.toMatch(/waiting/)
        fireEvent.playing(video())
        fireEvent.error(last)
        expect(button.className).toMatch(/waiting/)
        expect(button).toHaveTextContent(/^Play$/)
    })

    it('names the button after the events of the video, not after the click', () => {
        render(clip)
        const button = screen.getByRole('button')
        fireEvent.click(button)
        expect(button).toHaveAccessibleName('Play clip: A menu opens.')
        fireEvent.play(video())
        expect(button).toHaveTextContent(/^Play$/)
        fireEvent.playing(video())
        expect(button).toHaveAccessibleName('Pause clip: A menu opens.')
        expect(button).toHaveTextContent(/^Pause$/)
        fireEvent.click(button)
        expect(pause).toHaveBeenCalledTimes(1)
        expect(button).toHaveAccessibleName('Pause clip: A menu opens.')
        fireEvent.pause(video())
        expect(button).toHaveAccessibleName('Play clip: A menu opens.')
        expect(button).toHaveTextContent(/^Play$/)
        fireEvent.playing(video())
        fireEvent.ended(video())
        expect(button).toHaveAccessibleName('Play clip: A menu opens.')
    })

    it('goes back to "Play" when the browser refuses to play', async () => {
        play.mockImplementation(() => Promise.reject(new DOMException('No supported source', 'NotSupportedError')))
        render(clip)
        const button = screen.getByRole('button')
        await act(async () => {
            fireEvent.click(button)
            fireEvent.playing(video())
        })
        expect(button).toHaveAccessibleName('Play clip: A menu opens.')
    })
})
