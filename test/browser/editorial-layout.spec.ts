import fs from 'node:fs'
import { expect, test, type Locator } from '@playwright/test'
import tokens from '../../design-tokens/portfolio.tokens.json'
import { articles } from '../support/content'
import { buildItemPath } from '../../lib/routes'
import { expectImagesReady, themeButton } from '../support/browser'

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

test('captions keep a readable width beside a drawing and with large text @viewport-matrix', async ({ page }) => {
    test.setTimeout(120_000)
    for (const route of ['/projects/workbay/', '/research/economics-of-agent-memory/', '/research/agent-memory/', '/research/interrogating-agent-memory/', '/research/rotation-matrices/']) {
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

test('work and research images share continuous inset or wide figure layouts', async ({ page }) => {
    test.setTimeout(90_000)
    for (const { section, slug, file } of articles) {
        await page.goto(buildItemPath(section, slug))
        await page.evaluate(() => document.fonts.ready)
        const body = page.getByRole('article').locator('[data-article-body]')
        const canvas = (await body.boundingBox())!
        const contentFlow = await body.getAttribute('data-article-layout') === 'flow'
        const rootSize = await page.evaluate(() => Number.parseFloat(getComputedStyle(document.documentElement).fontSize))
        const wraps = page.viewportSize()!.width > tokens.breakpoint['tablet-end'].$value.value && canvas.width >= tokens.article.inset['minimum-container'].$value.value * rootSize
        for (const image of await body.locator('img').all()) {
            expect(await image.evaluate(element => element.closest('figure')?.getAttribute('data-layout')), `${section}/${slug}: image uses shared figure`).toMatch(/^(inset|wide)$/)
        }
        // A pair owns its children's layout. Only standalone insets float.
        const figures = await body.locator('figure[data-layout="inset"]').all()
        let standaloneIndex = 0
        for (const figure of figures) {
            if (await figure.evaluate(element => Boolean(element.closest('[data-diagram-pair]')))) continue
            if (contentFlow) {
                expect((await figure.boundingBox())!.width).toBeLessThanOrEqual(canvas.width)
            } else {
                expect((await figure.boundingBox())!.width / canvas.width).toBeCloseTo(wraps ? tokens.article.inset['width-share'].$value : 1, 1)
            }
            const side = contentFlow ? (await figure.getAttribute('data-side') === 'left' ? 'left' : 'right') : (standaloneIndex % 2 === 0 ? 'right' : 'left')
            standaloneIndex++
            await expect(figure).toHaveCSS('float', wraps ? side : 'none')
            await expect(figure.locator('figcaption')).toContainText(/\S/)
        }
        const expectedPairs = [...fs.readFileSync(file, 'utf8').matchAll(/<DiagramPair>([\s\S]*?)<\/DiagramPair>/g)]
            .map(match => [...match[1].matchAll(/\balt="([^"]*)"/g)].map(image => image[1]))
        const pairs = body.locator('[data-diagram-pair]')
        await expect(pairs).toHaveCount(expectedPairs.length)
        for (const [index, pair] of (await pairs.all()).entries()) {
            await expect(pair).toHaveCSS('display', 'flex')
            await expect(pair).toHaveCSS('flex-wrap', 'wrap')
            const children = pair.locator(':scope > figure')
            expect(await children.locator('img').evaluateAll(images => images.map(image => image.getAttribute('alt'))), 'pair keeps authored source order').toEqual(expectedPairs[index])
            for (const child of await children.all()) {
                await expect(child).toHaveCSS('float', 'none')
                await expect(child.locator('figcaption')).toContainText(/\S/)
            }
            await expectImagesReady(children.locator('img'))
            // Sample after every lazy image is decoded, in one viewport frame.
            // Scrolling a child between parent/child reads makes parentY stale.
            const { pairBox, samples, columnGap, rowGap } = await pair.evaluate(element => ({
                pairBox: element.getBoundingClientRect().toJSON(),
                columnGap: Number.parseFloat(getComputedStyle(element).columnGap),
                rowGap: Number.parseFloat(getComputedStyle(element).rowGap),
                samples: [...element.querySelectorAll(':scope > figure')].map(child => {
                    const image = child.querySelector('img')!
                    return {
                        box: child.getBoundingClientRect().toJSON(),
                        imageBox: image.getBoundingClientRect().toJSON(),
                        native: { width: image.naturalWidth, height: image.naturalHeight },
                    }
                }),
            }))
            for (const { box, imageBox, native } of samples) {
                expect(imageBox.width, 'diagram labels retain their intrinsic reading size').toBeCloseTo(native.width, 0)
                expect(imageBox.width / imageBox.height).toBeCloseTo(native.width / native.height, 2)
                expect(box.width).toBeCloseTo(Math.min(native.width, pairBox.width), 0)
                expect(box.x).toBeGreaterThanOrEqual(pairBox.x - 1)
                expect(box.x + box.width).toBeLessThanOrEqual(pairBox.x + pairBox.width + 1)
                expect(box.y).toBeGreaterThanOrEqual(pairBox.y - 1)
                expect(box.y + box.height).toBeLessThanOrEqual(pairBox.y + pairBox.height + 1)
            }
            const boxes = samples.map(sample => sample.box)
            const nativeWidths = samples.map(sample => sample.native.width)
            expect(boxes).toHaveLength(2)
            if (nativeWidths[0] + nativeWidths[1] + columnGap <= pairBox.width + 1) {
                expect(boxes[1].y, 'figures share a row when their intrinsic sizes fit').toBeCloseTo(boxes[0].y, 0)
                expect(boxes[1].x).toBeGreaterThanOrEqual(boxes[0].x + boxes[0].width + columnGap - 1)
            } else {
                expect(boxes[1].y, 'figures wrap in source order when their intrinsic sizes do not fit').toBeGreaterThanOrEqual(boxes[0].y + boxes[0].height + rowGap - 1)
            }
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${section}/${slug}: no page overflow`).toBeLessThanOrEqual(1)
    }
})

test('PhotoShelter keeps narrative continuity around alternating evidence', async ({ page }, testInfo) => {
    test.setTimeout(90_000)
    const height = page.viewportSize()!.height
    const widths = [page.viewportSize()!.width, ...(testInfo.project.name === 'desktop' ? [1025, 1440, 1680, 1920, 2560] : [])]
    for (const viewportWidth of widths) await test.step(`${viewportWidth} px`, async () => {
        await page.setViewportSize({ width: viewportWidth, height })
        await page.goto('/projects/photoshelter/')
        await page.evaluate(() => document.fonts.ready)
        const article = page.getByRole('article')
        const figures = article.locator('figure[data-layout="inset"]')
        await expect(figures).toHaveCount(3)
        const body = article.locator('[data-article-body]')
        const width = (await body.boundingBox())!.width
        const rootSize = await page.evaluate(() => Number.parseFloat(getComputedStyle(document.documentElement).fontSize))
        const wraps = viewportWidth > tokens.breakpoint['tablet-end'].$value.value && width >= tokens.article.inset['minimum-container'].$value.value * rootSize
        // From 64rem, the two clips and the text between them are three equal columns.
        const columns = wraps && width >= 64 * rootSize
        const gutter = tokens.spacing.large.$value.value

        for (const [index, figure] of (await figures.all()).entries()) {
            const media = figure.locator('img, video')
            await expect(media).toHaveCount(1)
            await expectMediaReady(media)
            await expect(figure.locator('figcaption')).toContainText(/\S/)
            const box = (await figure.boundingBox())!
            const isClip = await figure.locator('video').count() === 1
            if (isClip && columns) {
                const nativeWidth = await media.evaluate((element: HTMLVideoElement) => element.width)
                expect(box.width, 'a clip is one column, up to its own pixel width').toBeCloseTo(Math.min((width - 2 * gutter) / 3, nativeWidth), 0)
            } else {
                expect(box.width / width).toBeCloseTo(wraps ? tokens.article.inset['width-share'].$value : 1, 1)
            }
            await expect(figure).toHaveCSS('float', wraps ? (index % 2 === 0 ? 'right' : 'left') : 'none')
        }

        // Both clips show the menu, so they follow each other on a phone too.
        const keyboardClip = figures.nth(1)
        const mouseClip = figures.nth(2)
        expect(await keyboardClip.evaluate((element, next) => element.nextElementSibling === next, await mouseClip.elementHandle())).toBe(true)

        // One frame for all boxes, because the media checks scroll the page.
        const nextHeading = article.getByRole('heading', { name: 'Conventions and tests for later changes' })
        const { keyboardBox, mouseBox, headingTop, textEnd } = await nextHeading.evaluate(heading => {
            const [keyboard, mouse] = [...heading.parentElement!.querySelectorAll('figure:has(video)')].map(clip => clip.getBoundingClientRect().toJSON() as DOMRect)
            return {
                keyboardBox: keyboard,
                mouseBox: mouse,
                headingTop: heading.getBoundingClientRect().top,
                textEnd: heading.previousElementSibling!.getBoundingClientRect().bottom,
            }
        })
        expect(headingTop, 'the next section begins below the keyboard clip').toBeGreaterThanOrEqual(keyboardBox.bottom)
        expect(headingTop, 'the next section begins below the mouse clip').toBeGreaterThanOrEqual(mouseBox.bottom)
        // On a screen wider than 1920 px the text is shorter than the clips.
        if (viewportWidth <= 1920) expect(headingTop - textEnd, 'no large empty area above the next section').toBeLessThanOrEqual(130)

        if (wraps && viewportWidth <= 1920) {
            // A second paragraph must continue beside each clip, rather than
            // waiting for an image-and-paragraph row to finish.
            const firstLine = (start: RegExp) => article.locator('p').filter({ hasText: start }).evaluate(element => {
                const range = document.createRange()
                range.selectNodeContents(element)
                const line = range.getClientRects()[0]
                return { x: line.x, y: line.y, right: line.right }
            })
            const besideKeyboard = await firstLine(/^The focus problem came from the way/)
            expect(besideKeyboard.y).toBeGreaterThan(keyboardBox.y)
            expect(besideKeyboard.y).toBeLessThan(keyboardBox.bottom)
            expect(besideKeyboard.x).toBeGreaterThan(keyboardBox.right)

            const besideMouse = columns ? besideKeyboard : await firstLine(/^I built a custom keyboard layer/)
            expect(besideMouse.y).toBeGreaterThan(mouseBox.y)
            expect(besideMouse.y).toBeLessThan(mouseBox.bottom)
            expect(besideMouse.right).toBeLessThan(mouseBox.x)
        }
    })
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

test('shared case studies preserve the full canvas and limit standalone prose', async ({ page }, testInfo) => {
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
        const paragraphs = body.locator('[data-figure-start] > p:not(:has(img, picture))')
        expect(await paragraphs.count()).toBeGreaterThan(0)
        const hasWrappingImage = await body.locator('figure[data-layout="inset"]').evaluateAll(elements => elements.some(element => getComputedStyle(element).float !== 'none'))
        const type = await paragraphs.evaluateAll(elements => elements.map(element => {
            const font = getComputedStyle(element)
            const canvas = document.createElement('canvas')
            const ctx = canvas.getContext('2d')!
            ctx.font = `${font.fontSize} ${font.fontFamily}`
            return { width: element.getBoundingClientRect().width, character: ctx.measureText('0').width, leading: Number.parseFloat(font.lineHeight) / Number.parseFloat(font.fontSize) }
        }))
        for (const paragraph of type) {
            if (!hasWrappingImage) expect(paragraph.width / paragraph.character).toBeLessThanOrEqual(75)
            expect(paragraph.leading).toBeGreaterThanOrEqual(1.4)
        }
        if (route === '/projects/photoshelter/' && testInfo.project.name === 'desktop') {
            const rightFigure = (await body.locator('figure[data-layout="inset"]').first().boundingBox())!
            expect(rightFigure.x + rightFigure.width).toBeCloseTo(canvas.x + canvas.width, 0)
            expect(rightFigure.width / canvas.width).toBeCloseTo(tokens.article.inset['width-share'].$value, 1)
        }
        for (const caption of await articles.first().locator('figcaption').all()) {
            await expect(caption).toHaveCSS('opacity', '1')
        }
    }
})

test('full-size evidence opens a fitted modal with an icon close control and keyboard dismissal', async ({ page }) => {
    const firstAlt = 'MSNBC video interface with a large player, clip details and an Up next row on the left, and a list of latest videos on the right.'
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
        const inlineWidth = (await inlineImage.boundingBox())!.width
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
        if (page.viewportSize()!.width > 1024) expect(fittedWidth).toBeGreaterThan(inlineWidth)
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
    expect(await secondDialog.evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1)
    const closeButton = secondDialog.getByRole('button', { name: 'Close', exact: true })
    const closeBox = (await closeButton.boundingBox())!
    expect(closeBox.x).toBeGreaterThanOrEqual(0)
    expect(closeBox.x + closeBox.width).toBeLessThanOrEqual(page.viewportSize()!.width)
    await closeButton.click()
    await expect(secondDialog).toHaveCount(0)
    await expect(secondOpener).toBeFocused()
    await expect.poll(() => page.evaluate(() => document.body.style.overflow), 'Close after text resize completes scroll unlock').toBe(originalOverflow)
})

test('inset figures reflow with narrow screens and reader text settings', async ({ page }) => {
    for (const width of [320, 768, 1024, 1440, 1920]) {
        await page.setViewportSize({ width, height: 1000 })
        await page.goto('/projects/photoshelter/')
        await page.addStyleTag({ content: 'html { font-size: 200%; } #main-content article * { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } #main-content article p { margin-bottom: 2em !important; }' })
        const figures = page.getByRole('article').locator('figure[data-layout="inset"]')
        await expect(figures).toHaveCount(3)
        for (const figure of await figures.all()) await expect(figure).toHaveCSS('float', 'none')
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
        const media = figures.locator('img, video')
        await expect(media).toHaveCount(3)
        for (const item of await media.all()) {
            await expectMediaReady(item)
            const box = (await item.boundingBox())!
            expect(box.x).toBeGreaterThanOrEqual(0)
            expect(box.x + box.width).toBeLessThanOrEqual(width)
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
        await page.waitForTimeout(500)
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
        await page.waitForTimeout(1000)
        expect(await starts(clip)).toEqual([])
        await expect(button).toHaveText('Play')
        await button.click()
        await expect(button).toHaveText('Pause')
        await expect.poll(() => clip.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0)
        await button.click()
        await expect(button).toHaveText('Play')
    })
})
