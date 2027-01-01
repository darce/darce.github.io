import { expect, test, type Locator } from '@playwright/test'
import { articles } from '../support/content'
import { buildItemPath } from '../../lib/routes'
import { themeButton } from '../support/browser'

/** An image has loaded, or the poster of a clip has, and its box has the authored ratio. */
async function expectMediaReady(media: Locator) {
    await media.scrollIntoViewIfNeeded()
    if (await media.evaluate(element => element instanceof HTMLImageElement)) {
        await expect.poll(() => media.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true)
        return
    }
    const { posterWidth, ratio, authored } = await media.evaluate(async (element: HTMLVideoElement) => {
        const poster = new Image()
        poster.src = element.poster
        await poster.decode()
        const box = element.getBoundingClientRect()
        return { posterWidth: poster.naturalWidth, ratio: box.width / box.height, authored: element.width / element.height }
    })
    expect(posterWidth).toBeGreaterThan(0)
    expect(ratio, 'clip keeps its ratio').toBeCloseTo(authored, 2)
}

test('article captions share the masthead treatment without controls', async ({ page }) => {
    await page.goto('/projects/workbay/')
    const reference = await page.getByRole('article').locator('figure > figcaption').first().evaluate(element => {
        const style = getComputedStyle(element)
        return [style.fontFamily, style.fontSize, style.lineHeight, style.fontStyle, style.fontWeight, style.opacity, style.color]
    })
    for (const { section, slug } of articles) {
        await page.goto(buildItemPath(section, slug))
        const article = page.getByRole('article')
        await expect(article).toBeVisible()
        await expect(article.locator('figcaption button, figcaption a')).toHaveCount(0)
        for (const caption of await article.locator('figcaption').all()) {
            expect(await caption.evaluate(element => {
                const style = getComputedStyle(element)
                return [style.fontFamily, style.fontSize, style.lineHeight, style.fontStyle, style.fontWeight, style.opacity, style.color]
            })).toEqual(reference)
        }
    }
})

test('captions keep a readable width with large text @viewport-matrix', async ({ page }) => {
    test.setTimeout(120_000)
    for (const route of ['/projects/workbay/', '/research/economics-of-agent-memory/', '/research/agent-memory/', '/research/interrogating-agent-memory/']) {
        for (const enlarged of [false, true]) {
            await page.goto(route)
            if (enlarged) await page.addStyleTag({ content: 'html { font-size: 200%; }' })
            await page.evaluate(() => document.fonts.ready)
            const captions = page.getByRole('article').locator('figcaption')
            expect(await captions.count()).toBeGreaterThan(0)
            for (const width of [1025, 1100, 1280, 1440]) {
                await page.setViewportSize({ width, height: 1000 })
                const narrow = await captions.evaluateAll(elements => elements
                    .map(element => ({ width: Math.round(element.getBoundingClientRect().width), height: Math.round(element.getBoundingClientRect().height), text: element.textContent!.slice(0, 40) }))
                    .filter(caption => caption.width < 160))
                expect.soft(narrow, `${route} at ${width} px, enlarged=${enlarged}: narrow captions`).toEqual([])
            }
        }
    }
})

test('pictures and clips stay within their native width and captions span the media', async ({ page }) => {
    test.setTimeout(90_000)
    await page.setViewportSize({ width: 1920, height: 1080 })
    for (const { section, slug } of articles) {
        await page.goto(buildItemPath(section, slug))
        const figures = page.locator('[data-article-body] figure:not([data-square-or-wider])')
        for (const figure of await figures.all()) {
            const media = figure.locator('img, video')
            await expectMediaReady(media)
            const width = (await media.boundingBox())!.width
            const native = await media.evaluate(element => {
                const width = element.getAttribute('width')
                return width ? Number(width) : (element as HTMLImageElement).naturalWidth
            })
            expect(width, slug).toBeLessThanOrEqual(native + 1)
            const caption = figure.locator('figcaption')
            if (await caption.count()) expect((await caption.boundingBox())!.width).toBeGreaterThanOrEqual(width - 1)
        }
    }
})

test('table headers keep their words whole on a phone @viewport-matrix', async ({ page }) => {
    // It opens each article two times, which can take more than 30 seconds.
    test.setTimeout(90_000)
    let tables = 0
    for (const { section, slug } of articles) {
        for (const width of [360, 390]) {
            await page.setViewportSize({ width, height: 900 })
            await page.goto(buildItemPath(section, slug))
            await page.evaluate(() => document.fonts.ready)
            const found = page.getByRole('article').locator('table')
            tables += await found.count()
            const broken = await found.locator('th').evaluateAll(cells => cells.flatMap(cell => {
                const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT)
                const words: string[] = []
                while (walker.nextNode()) {
                    const text = walker.currentNode
                    for (const word of text.textContent!.matchAll(/[\p{L}\p{N}]+/gu)) {
                        const range = document.createRange()
                        range.setStart(text, word.index)
                        range.setEnd(text, word.index + word[0].length)
                        if (new Set([...range.getClientRects()].map(line => Math.round(line.top))).size > 1) words.push(word[0])
                    }
                }
                return words
            }))
            expect.soft(broken, `${section}/${slug} at ${width} px: words that break`).toEqual([])
            expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${section}/${slug} at ${width} px: no page overflow`).toBeLessThanOrEqual(0)
            for (const table of await found.all()) {
                const box = (await table.boundingBox())!
                expect.soft(box.x + box.width, `${section}/${slug} at ${width} px: table in the screen`).toBeLessThanOrEqual(width)
            }
        }
    }
    expect(tables).toBeGreaterThan(0)
})

test('shared case studies use the full canvas and readable line spacing', async ({ page }, testInfo) => {
    if (testInfo.project.name === 'desktop') await page.setViewportSize({ width: 1920, height: 1080 })
    for (const route of ['/projects/photoshelter/', '/projects/msnbc/', '/projects/workbay/']) {
        await page.goto(route)
        const articles = page.getByRole('article')
        await expect(articles).toHaveCount(1)
        await page.evaluate(() => document.fonts.ready)
        const body = articles.first().locator('[data-article-body]')
        const available = await articles.first().evaluate(element => {
            const style = getComputedStyle(element)
            return element.getBoundingClientRect().width - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight)
        })
        const canvas = (await body.boundingBox())!
        expect(canvas.width).toBeCloseTo(available, 0)
        for (const paragraph of await body.locator('p').all()) {
            const leading = await paragraph.evaluate(element => {
                const style = getComputedStyle(element)
                return parseFloat(style.lineHeight) / parseFloat(style.fontSize)
            })
            expect(leading).toBeGreaterThanOrEqual(1.4)
        }
        for (const caption of await articles.first().locator('figcaption').all()) {
            await expect(caption).toHaveCSS('opacity', '1')
        }
    }
})

test('a missing picture leaves room for several lines of text', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 })
    await page.route('**/msnbc-watch-full-mockup.*', route => route.abort())
    await page.goto('/projects/msnbc/')
    const button = page.getByRole('button', { name: /^Expand image: Three layouts/ })
    const image = button.locator('img')
    await image.scrollIntoViewIfNeeded()
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth === 0)).toBe(true)
    await expect(button).not.toHaveCSS('line-height', '0px')
    const line = await button.evaluate(element => {
        const sample = document.createElement('span')
        sample.style.position = 'absolute'
        sample.textContent = 'A'
        element.append(sample)
        const height = sample.getBoundingClientRect().height
        sample.remove()
        return height
    })
    expect(line).toBeGreaterThan(0)
    expect((await button.boundingBox())!.height).toBeGreaterThan(line)
})

test('the heuristics article links the app name to its project', async ({ page }) => {
    await page.goto('/research/heuristics-canon/')
    await expect(page.getByRole('article').getByRole('link', { name: 'Visual Search Workbench', exact: true }))
        .toHaveAttribute('href', '/projects/visual-search-workbench/')
})

test('full-size evidence opens a fitted modal with an icon close control and keyboard dismissal', async ({ page }) => {
    const firstAlt = 'The MSNBC player, clip details and Up next row appear on the left. The latest videos appear on the right.'
    const secondAlt = 'Three layouts of the video page, for a phone, a tablet and a desktop screen. On the phone and the tablet, the lists of videos run down the page. On the desktop they are horizontal rows, and a panel with comments stands beside the player.'
    await page.goto('/projects/msnbc/')
    const originalURL = page.url()
    const originalPages = page.context().pages().length
    const originalOverflow = await page.evaluate(() => document.body.style.overflow)
    const opener = page.getByRole('button', { name: `Expand image: ${firstAlt}`, exact: true })
    const body = page.locator('body')
    await expect(body).toHaveAttribute('data-theme', /^(light|dark)$/)
    const start = (await body.getAttribute('data-theme')) === 'dark' ? 'dark' : 'light'
    const other = start === 'dark' ? 'light' : 'dark'
    for (const theme of [start, other]) {
        if (theme === other) await themeButton(page).click()
        await expect(body).toHaveAttribute('data-theme', theme)
        await opener.scrollIntoViewIfNeeded()
        const inlineImage = page.getByRole('article').locator(`img[alt="${firstAlt}"]`)
        await expect.poll(() => inlineImage.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true)
        const { width: inlineWidth, height } = (await inlineImage.boundingBox())!
        expect(Math.abs((await opener.boundingBox())!.height - height)).toBeLessThanOrEqual(1)
        await opener.focus()
        await page.keyboard.press('Enter')
        const dialog = page.getByRole('dialog', { name: firstAlt, exact: true })
        await expect(dialog).toBeVisible()
        await expect(dialog).toHaveCSS('font-family', await page.getByRole('article').evaluate(element => getComputedStyle(element).fontFamily))
        await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toBeFocused()
        await expect(dialog.getByRole('button')).toHaveCount(1)
        const close = dialog.getByRole('button', { name: 'Close', exact: true })
        await expect(close.locator('svg[aria-hidden="true"]')).toHaveCount(1)
        await expect(close).toHaveText('')
        expect(page.url()).toBe(originalURL)
        expect(page.context().pages()).toHaveLength(originalPages)
        expect(await page.evaluate(() => document.body.style.overflow)).toBe('hidden')
        for (const key of ['Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab']) {
            await page.keyboard.press(key)
            expect(await dialog.evaluate(element => element.contains(document.activeElement))).toBe(true)
        }
        await opener.evaluate(element => element.focus())
        expect(await dialog.evaluate(element => element.contains(document.activeElement))).toBe(true)
        const image = dialog.getByRole('img', { name: firstAlt, exact: true })
        await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true)
        // Measure painted pixels, not the larger object-fit element box.
        const paintedWidth = () => image.evaluate((element: HTMLImageElement) => Math.min(element.clientWidth, element.clientHeight * element.naturalWidth / element.naturalHeight))
        const fittedWidth = await paintedWidth()
        // The picture in the article can be taller than a low window. The viewer then uses the full height.
        const widthAtFullHeight = await image.evaluate((element: HTMLImageElement) => element.clientHeight * element.naturalWidth / element.naturalHeight)
        if (page.viewportSize()!.width > 1024) expect(fittedWidth).toBeGreaterThanOrEqual(Math.min(inlineWidth, widthAtFullHeight) - 1)
        const viewport = dialog.getByRole('region', { name: 'Image', exact: true })
        expect(await viewport.evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1)
        expect(await viewport.evaluate(element => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(1)
        // Touching an inspected image must not trigger sibling-page navigation.
        await viewport.evaluate(element => {
            const touch = (x: number) => new Touch({ identifier: 1, target: element, clientX: x, clientY: 200 })
            element.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [touch(250)], changedTouches: [touch(250)] }))
            element.dispatchEvent(new TouchEvent('touchend', { bubbles: true, changedTouches: [touch(100)] }))
        })
        expect(page.url()).toBe(originalURL)
        await expect(dialog).toBeVisible()
        expect(await paintedWidth()).toBeCloseTo(fittedWidth, 0)
        await page.keyboard.press('Escape')
        await expect(dialog).toHaveCount(0)
        await expect(opener).toBeFocused()
        // Native dialog dismissal/focus return can precede the viewer's effect cleanup.
        await expect.poll(() => page.evaluate(() => document.body.style.overflow), 'Escape completes scroll unlock').toBe(originalOverflow)
        await opener.focus()
        await page.keyboard.press('Space')
        await dialog.getByRole('button', { name: 'Close', exact: true }).click()
        await expect(dialog).toHaveCount(0)
        await expect(opener).toBeFocused()
        await expect.poll(() => page.evaluate(() => document.body.style.overflow), 'Close completes scroll unlock').toBe(originalOverflow)
    }

    await page.addStyleTag({ content: 'html { font-size: 200%; }' })
    const secondOpener = page.getByRole('button', { name: `Expand image: ${secondAlt}`, exact: true })
    await secondOpener.click()
    const secondDialog = page.getByRole('dialog', { name: secondAlt, exact: true })
    await expect(secondDialog).toBeVisible()
    const region = secondDialog.getByRole('region', { name: 'Image', exact: true })
    expect((await region.boundingBox())!.height).toBeGreaterThan(page.viewportSize()!.height / 2)
    expect(await secondDialog.evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1)
    const closeButton = secondDialog.getByRole('button', { name: 'Close', exact: true })
    const closeBox = (await closeButton.boundingBox())!
    expect(closeBox.x).toBeGreaterThanOrEqual(0)
    expect(closeBox.x + closeBox.width).toBeLessThanOrEqual(page.viewportSize()!.width)

    await page.setViewportSize({ width: 1920, height: 1080 })
    const mockup = secondDialog.locator('img')
    await expect(mockup).toHaveCSS('max-width', '1280px')
    await expect(mockup).toHaveCSS('max-height', '695px')
    const painted = (await mockup.boundingBox())!
    expect(painted.width).toBeLessThanOrEqual(1280)
    expect(painted.height).toBeLessThanOrEqual(695)
    await closeButton.click()
    await expect(secondDialog).toHaveCount(0)
    await expect(secondOpener).toBeFocused()
    await expect.poll(() => page.evaluate(() => document.body.style.overflow), 'Close after text resize completes scroll unlock').toBe(originalOverflow)
})

test('the work cards stay inside the page with text at 200 %', async ({ page }) => {
    await page.goto('/work/')
    await page.addStyleTag({ content: 'html { font-size: 200%; }' })
    for (const width of [390, 1025]) {
        await page.setViewportSize({ width, height: 1000 })
        const cards = await page.locator('#main-content a:has(article)').evaluateAll(elements => elements.map(card => ({
            name: card.querySelector('h1, h2, h3, h4')!.textContent,
            right: card.getBoundingClientRect().right,
            cut: Math.max(...[card.firstElementChild!, ...card.querySelectorAll('h1, h2, h3, h4, p')].map(part => part.scrollWidth - part.clientWidth)),
        })))
        expect(cards.length).toBeGreaterThan(0)
        for (const { name, right, cut } of cards) {
            expect.soft(right, `${name} ends inside the page at ${width}px`).toBeLessThanOrEqual(width)
            expect.soft(cut, `${name} has no cut text at ${width}px`).toBeLessThanOrEqual(1)
        }
    }
})

test.describe('the clips of the PhotoShelter menu', () => {
    const state = (clip: Locator) => clip.evaluate((element: HTMLVideoElement) => ({
        ended: element.ended, paused: element.paused, atEnd: element.duration > 0 && element.duration - element.currentTime < 0.1,
    }))
    /** Counts the starts and keeps the position of each one. */
    const recordStarts = (clip: Locator) => clip.evaluate((element: HTMLVideoElement) => {
        element.dataset.starts = '[]'
        element.addEventListener('play', () => {
            element.dataset.starts = JSON.stringify([...JSON.parse(element.dataset.starts!), element.currentTime])
        })
    })
    const starts = async (clip: Locator) => JSON.parse((await clip.getAttribute('data-starts'))!) as number[]

    /** Wait for the browser to report the same threshold as the clip observer. */
    const reported = (clip: Locator) => clip.evaluate(element => new Promise<void>(resolve => {
        const observer = new IntersectionObserver(entries => {
            if (!entries.some(entry => entry.intersectionRatio >= 0.5)) return
            observer.disconnect()
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        }, { threshold: 0.5 })
        observer.observe(element)
    }))

    test('keep the poster and caption and hide the button when both sources fail', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'no-preference' })
        await page.route('**/photoshelter-*.{webm,mp4}', route => route.abort())
        await page.goto('/projects/photoshelter/')
        const figure = page.getByRole('article').locator('figure:has(video)').first()
        const clip = figure.locator('video')
        const button = figure.locator('button')
        await expect(button).toBeVisible()
        await clip.scrollIntoViewIfNeeded()
        await expect(button).toHaveCSS('visibility', 'hidden')
        await expect(clip).toBeVisible()
        await expectMediaReady(clip)
        await expect(figure.locator('figcaption')).toBeVisible()
    })

    test('play one time in view, stop on the last frame and start again with the button', async ({ page }) => {
        const errors: string[] = []
        page.on('pageerror', error => errors.push(error.message))
        await page.goto('/projects/photoshelter/')
        const figure = page.getByRole('article').locator('figure').filter({ has: page.locator('video') }).first()
        const clip = figure.locator('video')
        const button = figure.getByRole('button')
        await expect(clip).not.toHaveAttribute('controls')
        await expect(button).toHaveText('Play')
        await expect(button).toHaveAccessibleName(`Play clip: ${await clip.getAttribute('aria-label')}`)
        await recordStarts(clip)
        expect(await state(clip), 'the clip waits outside the viewport').toMatchObject({ paused: true, ended: false })

        await clip.scrollIntoViewIfNeeded()
        await expect(button).toHaveText('Pause')
        await expect(button).toHaveAccessibleName(/^Pause clip: /)
        const buttonWidth = (await button.boundingBox())!.width
        await expect.poll(() => state(clip), { timeout: 15_000 }).toEqual({ ended: true, paused: true, atEnd: true })
        await expect(button).toHaveText('Play')
        expect((await button.boundingBox())!.width, 'the caption does not move').toBeCloseTo(buttonWidth, 1)

        // Out of view and back: the clip stays on its last frame.
        await page.evaluate(() => scrollTo(0, 0))
        await expect(clip).not.toBeInViewport()
        await clip.scrollIntoViewIfNeeded()
        await reported(clip)
        expect(await state(clip)).toEqual({ ended: true, paused: true, atEnd: true })
        expect(await starts(clip)).toHaveLength(1)

        await button.click()
        await expect(button).toHaveText('Pause')
        await expect.poll(() => clip.evaluate((element: HTMLVideoElement) => !element.paused && element.currentTime > 0 && element.currentTime < 5)).toBe(true)
        const second = (await starts(clip))
        expect(second).toHaveLength(2)
        expect(second[1], 'the second start is at the beginning').toBeLessThan(0.5)

        await button.click()
        await expect(button).toHaveText('Play')
        expect(await state(clip)).toMatchObject({ paused: true, ended: false })
        expect(errors).toEqual([])
    })

    test('wait for the button with reduced motion', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.goto('/projects/photoshelter/')
        const figure = page.getByRole('article').locator('figure').filter({ has: page.locator('video') }).first()
        const clip = figure.locator('video')
        const button = figure.getByRole('button')
        await expect(clip).not.toHaveAttribute('controls')
        await recordStarts(clip)
        await clip.scrollIntoViewIfNeeded()
        await expect(clip).toBeInViewport({ ratio: 0.5 })
        await reported(clip)
        expect(await starts(clip)).toEqual([])
        await expect(button).toHaveText('Play')
        await button.click()
        await expect(button).toHaveText('Pause')
        await expect.poll(() => clip.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0)
        await button.click()
        await expect(button).toHaveText('Play')
    })
})
