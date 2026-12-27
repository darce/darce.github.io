import fs from 'node:fs'
import path from 'node:path'
import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test'
import { auditBrowser, changeTheme, expectCodeContrast, expectImagesReady, primaryNavigation, themeButton } from '../support/browser'

const route = '/research/visual-search-workbench-screen-reference/'

async function currentTheme(page: Page) {
    const body = page.locator('body')
    await expect(body).toHaveAttribute('data-theme', /^(light|dark)$/)
    return (await body.getAttribute('data-theme')) === 'dark' ? 'dark' : 'light'
}

async function ensureTheme(page: Page, theme: 'light' | 'dark') {
    if (await currentTheme(page) !== theme) await changeTheme(page)
    await expect(page.locator('body')).toHaveAttribute('data-theme', theme)
}

async function firstLine(paragraph: Locator) {
    return paragraph.evaluate(element => {
        const node = document.createTreeWalker(element, NodeFilter.SHOW_TEXT).nextNode()!
        const range = document.createRange()
        range.setStart(node, 0)
        range.setEnd(node, Math.min(node.textContent!.length, 20))
        return range.getBoundingClientRect().toJSON()
    })
}

async function captureArticleEvidence(page: Page, body: Locator, testInfo: TestInfo, slug: string, appearance: 'light' | 'dark') {
    await page.waitForFunction(theme => {
        const radix = document.querySelector('.radix-themes[data-is-root-theme]')
        const custom = document.querySelector(theme === 'dark' ? '.theme--dark' : '.theme--default')
        return document.body.getAttribute('data-theme') === theme && radix?.classList.contains(theme) && custom?.getAttribute('data-theme') === theme
    }, appearance)
    await page.evaluate(async () => {
        await Promise.all(document.getAnimations().filter(animation =>
            animation instanceof CSSTransition && /color|background/.test(animation.transitionProperty)
        ).map(animation => animation.finished.catch(() => {})))
        await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    })

    await expectImagesReady(body.locator('img'))
    await page.evaluate(() => window.scrollTo(0, 0))

    const profile = testInfo.project.name
    await page.screenshot({ path: testInfo.outputPath(`${slug}-${profile}-${appearance}-flow-full.png`), fullPage: true })

    const firstCode = body.locator('pre').first()
    if (await firstCode.count()) {
        await firstCode.screenshot({ path: testInfo.outputPath(`${slug}-${profile}-${appearance}-code-first-viewport.png`), animations: 'disabled' })
    }
    for (const [index, workflow] of (await body.locator('figure[data-workflow]').all()).entries()) {
        await workflow.screenshot({ path: testInfo.outputPath(`${slug}-${profile}-${appearance}-workflow-${index + 1}.png`), animations: 'disabled' })
    }
    if (slug === 'rotation-matrices') {
        const projection = body.locator('img[src*="rotation-f-projection"]')
        await expect(projection).toHaveCount(1)
        await projection.screenshot({ path: testInfo.outputPath(`${slug}-${profile}-${appearance}-projection.png`), animations: 'disabled' })
    }
    await page.evaluate(() => window.scrollTo(0, 0))
}

test('screen reference fits evidence to its content and flows copy beside it', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Checks desktop flow at several actual article widths')
    const diagramWidths: number[] = []
    for (const width of [1280, 1440, 1920]) {
        await page.setViewportSize({ width, height: 1000 })
        await page.goto(route)
        await page.evaluate(() => document.fonts.ready)
        const article = page.getByRole('article')
        const body = article.locator('[data-article-body]')
        const canvas = (await body.boundingBox())!
        const diagrams = body.locator('figure[data-workflow]')
        await expect(diagrams).toHaveCount(3)
        for (const diagram of await diagrams.all()) {
            const box = (await diagram.boundingBox())!
            const contentWidth = await diagram.locator('svg').evaluate(element => element.getBoundingClientRect().width)
            expect(box.width, 'caption does not reserve space beside the graphic').toBeCloseTo(contentWidth, 0)
            expect(box.width).toBeLessThan(canvas.width - 200)
        }
        const diagramBox = (await diagrams.first().boundingBox())!
        diagramWidths.push(diagramBox.width)
        const explanation = article.locator('p').filter({ hasText: /^The search uses an index/ })
        const line = await firstLine(explanation)
        expect(line.y).toBeGreaterThanOrEqual(diagramBox.y)
        expect(line.y).toBeLessThan(diagramBox.y + diagramBox.height)
        expect(line.x + line.width).toBeLessThan(diagramBox.x)
        const proseBox = (await explanation.boundingBox())!
        expect(diagramBox.x - proseBox.x - proseBox.width, 'evidence stays adjacent to the prose on wide canvases').toBeLessThanOrEqual(32)

        const figures = body.locator('figure[data-layout="inset"]')
        await expect(figures).toHaveCount(2)
        for (const figure of await figures.all()) {
            const image = figure.locator('img')
            await expectImagesReady(image)
            const figureBox = (await figure.boundingBox())!
            const imageBox = (await image.boundingBox())!
            expect(figureBox.width, 'caption does not reserve an empty image gutter').toBeCloseTo(imageBox.width, 0)
            const ratio = await image.evaluate(element => Number(element.getAttribute('width')) / Number(element.getAttribute('height')))
            expect(imageBox.width / imageBox.height).toBeCloseTo(ratio, 2)
            if (width === 1920) {
                const readingHeight = await image.evaluate(element => Number.parseFloat(getComputedStyle(element).maxBlockSize))
                expect(imageBox.height, 'large screenshots use their reading height instead of the lazy-image fallback width').toBeCloseTo(readingHeight, 0)
            }
        }
        const imageBox = (await figures.first().locator('img').boundingBox())!
        const imageCopy = await firstLine(article.locator('p').filter({ hasText: /^The Similarity view/ }))
        expect(imageCopy.y).toBeGreaterThanOrEqual(imageBox.y)
        expect(imageCopy.y).toBeLessThan(imageBox.y + imageBox.height)
        expect(imageCopy.x).toBeGreaterThan(imageBox.x + imageBox.width)
        for (const heading of await body.locator('h2, h3, h4, h5, h6').all()) {
            await expect(heading).toHaveCSS('border-top-width', '0px')
        }
        for (const paragraph of await body.locator('[data-figure-start] p').all()) {
            const measure = await paragraph.evaluate(element => {
                const font = getComputedStyle(element)
                const context = document.createElement('canvas').getContext('2d')!
                context.font = `${font.fontSize} ${font.fontFamily}`
                const range = document.createRange()
                range.selectNodeContents(element)
                const lines = new Map<number, { left: number; right: number }>()
                for (const rect of range.getClientRects()) {
                    const key = Math.round(rect.top * 100)
                    const line = lines.get(key)
                    lines.set(key, { left: Math.min(line?.left ?? rect.left, rect.left), right: Math.max(line?.right ?? rect.right, rect.right) })
                }
                return Math.max(...[...lines.values()].map(line => line.right - line.left)) / context.measureText('0').width
            })
            expect(measure, 'prose retains a readable measure').toBeLessThanOrEqual(75)
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
    }
    expect(Math.max(...diagramWidths) - Math.min(...diagramWidths), 'graphic width follows its own reading size, not a canvas fraction').toBeLessThanOrEqual(1)
})

test('query explanation and storyboard share a row above a full-width screenshot', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'The explanation and diagram share a row at desktop widths')
    for (const width of [1280, 1440, 1920]) {
        await page.setViewportSize({ width, height: 1000 })
        await page.goto(route)
        await page.evaluate(() => document.fonts.ready)
        const body = page.getByRole('article').locator('[data-article-body]')
        const section = body.locator('section').filter({ has: page.getByRole('heading', { name: '2. Make a result the next query', exact: true }) })
        const image = section.locator('figure img')
        await expectImagesReady(image)
        const diagram = (await section.locator('figure[data-workflow="similar"]').boundingBox())!
        const copy = await firstLine(section.locator('p').first())
        const lastParagraph = (await section.locator('p').last().boundingBox())!
        expect(copy.y).toBeGreaterThanOrEqual(diagram.y)
        expect(copy.y).toBeLessThan(diagram.y + diagram.height)
        expect(copy.x + copy.width).toBeLessThan(diagram.x)
        const screenshot = (await image.boundingBox())!
        const canvas = (await body.boundingBox())!
        expect(screenshot.y).toBeGreaterThanOrEqual(Math.max(diagram.y + diagram.height, lastParagraph.y + lastParagraph.height))
        expect(screenshot.x).toBeCloseTo(canvas.x, 0)
        expect(screenshot.width).toBeCloseTo(canvas.width, 0)
        const ratio = await image.evaluate((element: HTMLImageElement) => element.naturalWidth / element.naturalHeight)
        expect(screenshot.width / screenshot.height).toBeCloseTo(ratio, 2)
    }
})

test('screen reference stacks at narrow widths and enlarged text while retaining readable diagrams', async ({ page }) => {
    for (const [width, enlarged] of [[320, false], [768, false], [1024, false], [1440, true], [1920, true]] as const) {
        await page.setViewportSize({ width, height: 1000 })
        await page.goto(route)
        if (enlarged) await page.addStyleTag({ content: 'html { font-size: 200%; } article * { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } article p { margin-bottom: 2em !important; }' })
        const body = page.getByRole('article').locator('[data-article-body]')
        for (const figure of await body.locator('figure').all()) {
            await expect(figure).toHaveCSS('float', 'none')
            const box = (await figure.boundingBox())!
            expect(box.x).toBeGreaterThanOrEqual(0)
            expect(box.x + box.width).toBeLessThanOrEqual(width)
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
    }
})

test('screen reference retains labelled schematics and image inspection in both themes', async ({ page }, testInfo) => {
    await page.goto(route)
    for (const theme of ['light', 'dark'] as const) {
        await ensureTheme(page, theme)
        await auditBrowser(page)
        const body = page.getByRole('article').locator('[data-article-body]')
        const diagrams = body.locator('figure[role="img"]')
        for (const diagram of await diagrams.all()) {
            await expect(diagram).toHaveAttribute('aria-label', /\S/)
            await expect(diagram.locator('svg[aria-hidden="true"]')).toHaveCount(1)
        }
        const opener = body.locator('figure[data-layout="inset"] button').first()
        await opener.focus()
        await page.keyboard.press('Enter')
        await expect(page.getByRole('dialog')).toBeVisible()
        const dialog = page.getByRole('dialog')
        await dialog.locator('img').evaluate(image => (image as HTMLImageElement).decode())
        await dialog.screenshot({ path: testInfo.outputPath(`visual-search-screen-reference-${testInfo.project.name}-${theme}-viewer.png`), animations: 'disabled' })
        await page.keyboard.press('Escape')
        await expect(page.getByRole('dialog')).toHaveCount(0)
        await expect(opener).toBeFocused()
    }
})

const researchSlugs = [
    'agent-memory', 'visual-search-workbench-process', 'interrogating-agent-memory',
    'economics-of-agent-memory', 'heuristics-canon', 'rotation-matrices', 'order-book',
]

test('theme switching preserves the preference and article across both directions and reload', async ({ page }) => {
    test.setTimeout(90_000)
    await page.goto('/research/rotation-matrices/')
    const body = page.getByRole('article').locator('[data-article-body]')
    const originalCode = await body.locator('pre').allTextContents()
    const start = await currentTheme(page)
    const other = start === 'dark' ? 'light' : 'dark'
    for (const appearance of [other, start, other]) {
        await changeTheme(page)
        expect(await page.evaluate(() => localStorage.getItem('theme-preference'))).toBe(appearance)
        expect(await body.locator('pre').allTextContents()).toEqual(originalCode)
    }
    await page.reload()
    await expect(themeButton(page)).toHaveAttribute('aria-label', `Switch to ${start} mode`)
    await expect(page.locator('body')).toHaveAttribute('data-theme', other)
    await auditBrowser(page)
    await expectCodeContrast(body.locator('pre code'))
    await changeTheme(page)
    expect(await page.evaluate(() => localStorage.getItem('theme-preference'))).toBe(start)
})

for (const slug of researchSlugs) {
    for (const theme of ['light', 'dark'] as const) {
        test(`${slug} retains complete evidence, source order and accessible diagrams in ${theme}`, async ({ page }) => {
            if (slug === 'rotation-matrices') test.setTimeout(90_000)
            // Avoid depending on a successful external market connection.
            await page.routeWebSocket(/binance/, socket => socket.close())
            await page.goto(`/research/${slug}/`)
            await page.evaluate(() => document.fonts.ready)
            const article = page.getByRole('article')
            const body = article.locator('[data-article-body]')
            await expect(body).toHaveAttribute('data-article-layout', 'flow')
            const source = fs.readFileSync(path.join(process.cwd(), 'content/research', slug + '.mdx'), 'utf8')
            const fences = [...source.matchAll(/^```[^\n]*\n([\s\S]*?)^```/gm)].map(match => match[1])
            const blocks = body.locator('pre')
            await expect(blocks).toHaveCount(fences.length)
            await ensureTheme(page, theme)
            await expectImagesReady(body.locator('img'))
            await auditBrowser(page)
            await expectCodeContrast(blocks.locator('code'))
            const viewportWidth = page.viewportSize()!.width
            const canvas = (await body.boundingBox())!
            for (const [index, block] of (await blocks.all()).entries()) {
                expect(await block.textContent(), 'all code bytes survive highlighting in source order').toBe(fences[index])
                await expect(block).toHaveCSS('white-space', 'pre')
                await expect(block.locator('code')).toHaveCSS('white-space', 'pre')
                await expect(block.locator('code')).toHaveCSS('overflow-x', 'visible')
                await expect(block.locator('code')).toHaveCSS('overflow-y', 'visible')
                await expect(block).toHaveCSS('overflow-x', 'auto')
                const columns = Number(await block.getAttribute('data-code-columns'))
                if (columns >= 68) {
                    await expect(block).toHaveAttribute('data-code-layout', 'wide')
                    await expect(block).toHaveCSS('float', 'none')
                    const box = (await block.boundingBox())!
                    expect(box.width).toBeCloseTo(canvas.width, 0)
                    if (viewportWidth >= 1440) {
                        expect(await block.evaluate(element => element.scrollWidth - element.clientWidth), 'complete long lines fit when the canvas is wide enough').toBeLessThanOrEqual(1)
                    }
                }
            }
            for (const heading of await body.locator('h2').all()) await expect(heading).toHaveCSS('border-top-width', '0px')
            for (const diagram of await body.locator('[data-workflow]').all()) {
                await expect(diagram).toHaveAttribute('aria-label', /\S/)
                await expect(diagram.locator('svg')).toHaveAttribute('aria-hidden', 'true')
                for (const text of await diagram.locator('svg text').all()) {
                    expect(await text.evaluate(element => Number.parseFloat(getComputedStyle(element).fontSize) * (element as SVGGraphicsElement).getScreenCTM()!.a)).toBeGreaterThanOrEqual(13)
                }
            }
            for (const figure of await body.locator('figure[data-layout]').all()) {
                const image = figure.locator('img')
                await expect(image).toHaveAttribute('alt', /\S/)
                await expect(figure.locator('figcaption')).toContainText(/\S/)
                const box = (await image.boundingBox())!
                const { nativeWidth, ratio } = await image.evaluate((element: HTMLImageElement) => ({
                    nativeWidth: Number(element.getAttribute('width')) || element.naturalWidth,
                    ratio: element.naturalWidth / element.naturalHeight,
                }))
                expect(box.width / box.height).toBeCloseTo(ratio, 1)
                if (viewportWidth >= 1280 && nativeWidth <= canvas.width) {
                    const trigger = figure.getByRole('button', { name: /^Expand image:/ })
                    const alt = await image.getAttribute('alt')
                    const overflow = await trigger.evaluate(element => element.scrollWidth - element.clientWidth)
                    expect(overflow, `${alt}: the full image is visible when it fits the article canvas`).toBeLessThanOrEqual(1)
                    expect((await figure.boundingBox())!.width, `${alt}: the figure has room for the native image width`).toBeGreaterThanOrEqual(nativeWidth - 2)
                }
            }
            if (viewportWidth >= 1280 && /^masthead:/m.test(source)) {
                const mastheadFigure = article.locator('figure[data-article-masthead]')
                const masthead = mastheadFigure.locator('img')
                await expect(masthead).toHaveCount(1)
                await expectImagesReady(masthead)
                const { width, height } = (await masthead.boundingBox())!
                expect(height, 'the masthead image height stays bounded on desktop').toBeLessThanOrEqual(420)
                const ratio = await masthead.evaluate((image: HTMLImageElement) => image.naturalWidth / image.naturalHeight)
                expect(width / height, 'the masthead keeps its original proportions').toBeCloseTo(ratio, 2)
                const figureBox = (await mastheadFigure.boundingBox())!
                const metaBox = (await article.locator('div:has(+ figure[data-article-masthead])').boundingBox())!
                expect(Math.abs(figureBox.width - metaBox.width), 'the masthead spans the metadata column').toBeLessThanOrEqual(2)
            }
            expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
        })
        test(`${slug} captures full article and detail evidence in ${theme}`, async ({ page }, testInfo) => {
            await page.routeWebSocket(/binance/, socket => socket.close())
            await page.goto(`/research/${slug}/`)
            await page.evaluate(() => document.fonts.ready)
            await ensureTheme(page, theme)
            const body = page.getByRole('article').locator('[data-article-body]')
            await captureArticleEvidence(page, body, testInfo, slug, theme)
        })
    }
}

async function keyboardScrollToLineEnd(block: Locator) {
    const page = block.page()
    await block.scrollIntoViewIfNeeded()
    const maximum = await block.evaluate(element => element.scrollWidth - element.clientWidth)
    expect(maximum, 'this check must exercise an actual overflowing code region').toBeGreaterThan(1)
    // Enter through the document's Tab sequence, including image buttons.
    for (let tabs = 0; tabs < 100 && !await block.evaluate(element => element === document.activeElement); tabs++) {
        await page.keyboard.press('Tab')
    }
    await expect(block).toBeFocused()
    await page.keyboard.press('Home')
    expect(await block.evaluate(element => element.scrollLeft)).toBe(0)
    await page.keyboard.press('ArrowRight')
    expect(await block.evaluate(element => element.scrollLeft), 'real ArrowRight immediately scrolls the focused pre').toBeGreaterThan(0)
    await page.keyboard.press('ArrowLeft')
    expect(await block.evaluate(element => element.scrollLeft), 'real ArrowLeft immediately reverses the discrete step').toBe(0)
    await page.keyboard.press('ArrowRight')
    expect(await block.evaluate(element => element.scrollLeft)).toBeGreaterThan(0)
    await page.keyboard.press('End')
    expect(await block.evaluate(element => element.scrollWidth - element.clientWidth - element.scrollLeft), 'End immediately reaches the whole long-line extent').toBeLessThanOrEqual(1)
    const lineEnds = await block.locator('code').evaluate(code => {
        const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT)
        const nodes: Text[] = []
        for (let node = walker.nextNode(); node; node = walker.nextNode()) nodes.push(node as Text)
        const text = code.textContent!
        const offsets = [...text.matchAll(/\S(?=\s*(?:\n|$))/g)].map(match => match.index)
        const ends = offsets.map(offset => {
            let remaining = offset
            const node = nodes.find(node => {
                if (remaining < node.length) return true
                remaining -= node.length
                return false
            })!
            const range = document.createRange()
            range.setStart(node, remaining)
            range.setEnd(node, remaining + 1)
            const rect = range.getBoundingClientRect()
            return { left: rect.left, right: rect.right }
        })
        const pre = code.closest('pre')!
        const region = pre.getBoundingClientRect()
        return { ends, viewportLeft: region.left + pre.clientLeft, viewportRight: region.left + pre.clientLeft + pre.clientWidth }
    })
    const rightmost = lineEnds.ends.reduce((a, b) => b.right > a.right ? b : a)
    expect(rightmost.left, 'the terminal character of the longest rendered line is visible at End').toBeGreaterThanOrEqual(lineEnds.viewportLeft - 1)
    expect(rightmost.right).toBeLessThanOrEqual(lineEnds.viewportRight + 1)
    // Home exposes the beginning, not necessarily the end of the final line.
    await page.keyboard.press('Home')
    expect(await block.evaluate(element => element.scrollLeft)).toBe(0)
    const sourceGlyph = (edge: 'first' | 'last') => block.locator('code').evaluate((code, edge) => {
        const pre = code.closest('pre')!
        const range = document.createRange()
        const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT)
        let target: Text | null = null
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            if (!node.textContent?.trim()) continue
            target = node as Text
            if (edge === 'first') break
        }
        const text = target!.textContent!
        const offset = edge === 'first' ? text.length - text.trimStart().length : text.trimEnd().length - 1
        range.setStart(target!, offset)
        range.setEnd(target!, offset + 1)
        const rect = range.getBoundingClientRect()
        const region = pre.getBoundingClientRect()
        return { left: rect.left, right: rect.right, viewportLeft: region.left + pre.clientLeft, viewportRight: region.left + pre.clientLeft + pre.clientWidth }
    }, edge)
    const beginning = await sourceGlyph('first')
    expect(beginning.left, 'the beginning-of-code glyph is visible at Home').toBeGreaterThanOrEqual(beginning.viewportLeft - 1)
    expect(beginning.right).toBeLessThanOrEqual(beginning.viewportRight + 1)

    let finalGlyph = await sourceGlyph('last')
    const visible = (glyph: typeof finalGlyph) => glyph.left >= glyph.viewportLeft - 1 && glyph.right <= glyph.viewportRight + 1
    if (!visible(finalGlyph)) {
        await page.keyboard.press('End')
        expect(await block.evaluate(element => element.scrollWidth - element.clientWidth - element.scrollLeft)).toBeLessThanOrEqual(1)
        finalGlyph = await sourceGlyph('last')
    }
    // A shorter final line can fall left of the viewport at End. Reach it
    // using real, bounded discrete arrow input, measuring after each command.
    for (let arrows = 0; arrows < 100 && !visible(finalGlyph); arrows++) {
        await page.keyboard.press(finalGlyph.left < finalGlyph.viewportLeft - 1 ? 'ArrowLeft' : 'ArrowRight')
        finalGlyph = await sourceGlyph('last')
    }
    await expect(block).toBeFocused()
    expect(finalGlyph.left, 'the final source character is reachable by keyboard').toBeGreaterThanOrEqual(finalGlyph.viewportLeft - 1)
    expect(finalGlyph.right).toBeLessThanOrEqual(finalGlyph.viewportRight + 1)
    // Return to the beginning so evidence captures do not retain a clipped line.
    await page.keyboard.press('Home')
    expect(await block.evaluate(element => element.scrollLeft)).toBe(0)
}

for (const slug of researchSlugs) {
    for (const [width, enlarged] of [[320, false], [768, false], [320, true], [1440, true]] as const) {
        // research.config runs these explicit viewports once, in desktop.
        test(`${slug} contains code overflow at ${width}px and ${enlarged ? '200%' : '100%'} root-font text resize @viewport-matrix`, async ({ page }) => {
            if (slug === 'rotation-matrices') test.setTimeout(90_000)
            await page.routeWebSocket(/binance/, socket => socket.close())
            await page.setViewportSize({ width, height: 1000 })
            await page.goto(`/research/${slug}/`)
            if (enlarged) await page.addStyleTag({ content: 'html { font-size: 200%; }' })
            await page.evaluate(() => document.fonts.ready)
            const body = page.getByRole('article').locator('[data-article-body]')
            await primaryNavigation(page).focus()
            let overflowing = 0
            let intrinsicOverflowing = 0
            for (const block of await body.locator('pre').all()) {
                await expect(block).toHaveCSS('float', 'none')
                await expect(block.locator('code')).toHaveCSS('overflow-x', 'visible')
                await expect(block.locator('code')).toHaveCSS('overflow-y', 'visible')
                const maximum = await block.evaluate(element => element.scrollWidth - element.clientWidth)
                // Labelled ASCII illustrations have a prose alternative and
                // intentionally omit code tab stops; every code scroller must work.
                const illustration = await block.evaluate(element => Boolean(element.closest('figure[role="img"]')))
                if (maximum > 1 && !illustration) {
                    await expect(block).toHaveAttribute('tabindex', '0')
                    await keyboardScrollToLineEnd(block)
                    overflowing++
                    if (await block.getAttribute('data-code-layout') === 'intrinsic') intrinsicOverflowing++
                }
            }
            if (width === 320 && ['rotation-matrices', 'order-book'].includes(slug)) expect(overflowing, `${slug}: keyboard proof includes an overflowing region, enlarged=${enlarged}`).toBeGreaterThan(0)
            if (width === 320 && slug === 'order-book') expect(intrinsicOverflowing, 'normally short code still scrolls when the viewport is narrow').toBeGreaterThan(0)
            expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${slug}, ${width}px, enlarged=${enlarged}`).toBeLessThanOrEqual(1)
        })
    }
}

test('short market payload takes intrinsic width and leaves usable copy beside it', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Desktop intrinsic width check')
    await page.setViewportSize({ width: 1920, height: 1000 })
    await page.goto('/research/order-book/')
    const body = page.getByRole('article').locator('[data-article-body]')
    const code = body.locator('pre[data-code-layout="intrinsic"]').first()
    await expect(code).toHaveCSS('float', 'right')
    const box = (await code.boundingBox())!
    const canvas = (await body.boundingBox())!
    expect(box.width).toBeLessThan(canvas.width - 250)
    const copy = await firstLine(body.locator('p').filter({ hasText: /^The first bid level/ }))
    expect(copy.y).toBeGreaterThanOrEqual(box.y)
    expect(copy.y).toBeLessThan(box.y + box.height)
    expect(copy.x + copy.width).toBeLessThan(box.x)
})

test('a pair of drawings keeps space below it @viewport-matrix', async ({ page }) => {
    for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 900 })
        await page.goto('/research/rotation-matrices/')
        await page.evaluate(() => document.fonts.ready)
        const pairs = page.getByRole('article').locator('[data-diagram-pair]')
        await expect(pairs).toHaveCount(3)
        // The last pair of a row ends the row, so the next row follows it.
        const spaces = await pairs.evaluateAll(elements => elements.map(element =>
            (element.nextElementSibling ?? element.closest('[data-essay-row]')!.nextElementSibling)!.getBoundingClientRect().top - element.getBoundingClientRect().bottom))
        for (const space of spaces) {
            if (width === 390) expect.soft(space, `space below a pair at ${width} px`).toBeCloseTo(24, 0)
            else expect.soft(space, `space below a pair at ${width} px`).toBeGreaterThanOrEqual(23)
        }
    }
})

const essay = '/research/rotation-matrices/'

async function openEssay(page: Page, width: number, enlarged = false) {
    await page.setViewportSize({ width, height: 1000 })
    await page.goto(essay)
    if (enlarged) await page.addStyleTag({ content: 'html { font-size: 200%; }' })
    await page.evaluate(() => document.fonts.ready)
    const body = page.getByRole('article').locator('[data-article-body]')
    await expectImagesReady(body.locator('img'))
    // The short column of a row moves with the window, so measure from the top.
    await page.evaluate(() => window.scrollTo(0, 0))
    return body
}

for (const width of [1440, 1680, 1920, 2560]) {
    test(`the rows of the rotation essay use the canvas at ${width}px @viewport-matrix`, async ({ page }) => {
        const body = await openEssay(page, width)
        const { canvas, rows, rootSize } = await body.evaluate(element => {
            const canvas = element.getBoundingClientRect()
            return {
                canvas: canvas.toJSON() as DOMRect,
                rootSize: Number.parseFloat(getComputedStyle(document.documentElement).fontSize),
                rows: [...element.querySelectorAll<HTMLElement>('[data-essay-row]')].map(row => ({
                    kind: row.dataset.essayRow!,
                    name: row.textContent!.trim().slice(0, 40),
                    top: row.getBoundingClientRect().top,
                    text: row.querySelector('[data-essay-text]')!.getBoundingClientRect().toJSON() as DOMRect,
                    figure: row.querySelector('[data-essay-figure]')?.getBoundingClientRect().toJSON() as DOMRect | undefined,
                    drawings: [...row.querySelectorAll('figure')].map(figure => {
                        const image = figure.querySelector('img')!
                        return { box: figure.getBoundingClientRect().toJSON() as DOMRect, scale: image.getBoundingClientRect().width / Number(image.getAttribute('width')) }
                    }),
                    plates: [...row.querySelectorAll('pre')].map(pre => {
                        const range = document.createRange()
                        range.selectNodeContents(pre.querySelector('code')!)
                        const box = pre.getBoundingClientRect()
                        const lineEnd = Math.max(...[...range.getClientRects()].map(rect => rect.right))
                        // The code itself is a block as wide as the plate, so measure its text only.
                        const walker = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT)
                        let textEnd = 0
                        while (walker.nextNode()) {
                            range.selectNodeContents(walker.currentNode)
                            for (const rect of range.getClientRects()) textEnd = Math.max(textEnd, rect.right)
                        }
                        return { box: box.toJSON() as DOMRect, free: box.right - Number.parseFloat(getComputedStyle(pre).paddingRight) - Math.min(lineEnd, textEnd), overflow: pre.scrollWidth - pre.clientWidth }
                    }),
                })),
            }
        })
        const large = canvas.width >= 88 * rootSize
        expect(rows).toHaveLength(15)
        for (const { kind, name, top, text, drawings, plates } of rows) {
            const last = Math.max(...[...drawings, ...plates].map(({ box }) => box.right))
            if (drawings.length + plates.length) {
                expect.soft(canvas.right - last, `${name}: free space at the right`).toBeLessThanOrEqual(width === 2560 ? 330 : 130)
                expect.soft(last, `${name}: inside the canvas`).toBeLessThanOrEqual(canvas.right + 1)
            }
            for (const { free, overflow } of plates) {
                if (kind !== 'complete') expect.soft(free, `${name}: free space in the plate`).toBeLessThanOrEqual(48)
                expect.soft(overflow, `${name}: the plate shows its whole lines`).toBeLessThanOrEqual(0)
            }
            for (const { scale } of drawings) {
                expect.soft(scale, `${name}: size of a drawing`).toBeGreaterThanOrEqual(0.99)
                expect.soft(scale, `${name}: size of a drawing`).toBeLessThanOrEqual(1.51)
            }
            expect.soft(text.top, `${name}: the text starts at the top`).toBeCloseTo(top, 0)
        }
        const drawings = rows.filter(row => row.kind === 'group').flatMap(row => row.drawings)
        expect(drawings).toHaveLength(4)
        expect(drawings[3].box.x, 'the two end positions stand one above the other').toBeCloseTo(drawings[1].box.x, 0)
        expect(drawings[3].box.y).toBeGreaterThan(drawings[1].box.bottom)
        const spread = (values: number[]) => Math.max(...values) - Math.min(...values)
        if (large) {
            expect(spread(rows.flatMap(row => row.figure ? [row.figure.left] : [])), 'one edge for all figures').toBeLessThanOrEqual(1)
            expect(spread(rows.filter(row => row.kind !== 'complete').flatMap(row => row.plates.map(plate => plate.box.left))), 'one edge for all plates').toBeLessThanOrEqual(1)
        }
    })
}

test('the rows of the rotation essay keep their parts apart and in the page @viewport-matrix', async ({ page }) => {
    test.setTimeout(180_000)
    for (const enlarged of [false, true]) {
        for (const width of [320, 390, 768, 1025, 1280, 1440, 1920, 2560]) {
            const body = await openEssay(page, width, enlarged)
            const problems = await body.evaluate(element => {
                const parts = [...element.querySelectorAll('h2, h3, p, pre, figcaption, figure button, [data-vertex-id]')]
                    .map(part => ({ part, name: part.textContent!.trim().slice(0, 30) || part.tagName, box: part.getBoundingClientRect() }))
                const canvas = element.getBoundingClientRect()
                return parts.flatMap(({ part, name, box }, index) => [
                    ...(box.left < canvas.left - 1 || box.right > canvas.right + 1 ? [`${name} leaves the canvas`] : []),
                    ...parts.slice(index + 1)
                        // The corners of the cube pass in front of each other.
                        .filter(other => !(part.matches('[data-vertex-id]') && other.part.matches('[data-vertex-id]')))
                        .filter(({ box: other }) => box.left < other.right - 1 && other.left < box.right - 1 && box.top < other.bottom - 1 && other.top < box.bottom - 1)
                        .map(other => `${name} overlaps ${other.name}`),
                ])
            })
            expect.soft(problems, `${width}px, enlarged=${enlarged}`).toEqual([])
            expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `page overflow at ${width}px, enlarged=${enlarged}`).toBeLessThanOrEqual(0)
            if (width <= 768) expect.soft(await body.locator('[data-essay-row]').evaluateAll(rows => rows.map(row => getComputedStyle(row).display)), `one column at ${width}px`).not.toContain('grid')
        }
    }
})

test('the short column of an essay row stays in view beside the long one @viewport-matrix', async ({ page }) => {
    const body = await openEssay(page, 1920)
    // The columns differ by more than 200 px in each of these rows.
    const rows = [
        { name: 'a pair of drawings', holds: 'img[src*="rotation-ccw"]', short: '[data-essay-figure]', long: '[data-essay-text]' },
        { name: 'the drawing of the projection', holds: 'img[src*="rotation-perspective"]', short: '[data-essay-figure]', long: '[data-essay-text]' },
        { name: 'the group of four drawings', holds: 'img[src*="rotation-combine-1"]', short: '[data-essay-text]', long: '[data-essay-figure]' },
        { name: 'the text beside a plate', holds: 'h3:text("Around the x-axis")', short: '[data-essay-text]', long: '[data-essay-code]' },
        { name: 'the plate beside a long text', holds: 'pre:has-text("export const transformPoints")', short: '[data-essay-code]', long: '[data-essay-text]' },
    ]
    for (const { name, holds, short, long } of rows) {
        const row = body.locator('[data-essay-row]:not([data-essay-row="complete"])').filter({ has: page.locator(holds) })
        await expect(row).toHaveCount(1)
        const boxes = await row.evaluate(async (element, [short, long]) => {
            const [shortPart, longPart] = [element.querySelector(short)!, element.querySelector(long)!]
            // The window shows only the end of the long column, as high as the short one.
            const space = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) * 2
            window.scrollBy({ top: longPart.getBoundingClientRect().bottom - shortPart.getBoundingClientRect().height - space, behavior: 'instant' })
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
            const box = (part: Element) => part.getBoundingClientRect().toJSON() as DOMRect
            return { row: box(element), short: box(shortPart), long: box(longPart) }
        }, [short, long])
        expect.soft(boxes.long.top, `${name}: the start of the long column is out of view`).toBeLessThan(0)
        expect.soft(boxes.short.top, `${name}: the short column is in view`).toBeGreaterThanOrEqual(0)
        expect.soft(boxes.short.bottom, `${name}: the short column is in view`).toBeLessThanOrEqual(1000)
        expect.soft(boxes.short.top, `${name}: the short column is in its row`).toBeGreaterThanOrEqual(boxes.row.top)
        expect.soft(boxes.short.bottom, `${name}: the short column is in its row`).toBeLessThanOrEqual(boxes.row.bottom + 1)
    }
})

test('a column that stays in view fits into a low window @viewport-matrix', async ({ page }) => {
    test.setTimeout(90_000)
    for (const width of [1440, 1680, 1920, 2240, 2560]) {
        const body = await openEssay(page, width)
        await page.setViewportSize({ width, height: 640 })
        const { count, high } = await body.evaluate(element => {
            const parts = [...element.querySelectorAll('[data-essay-row] > *')].filter(part => getComputedStyle(part).position === 'sticky')
            return {
                count: parts.length,
                high: parts.filter(part => {
                    const height = part.getBoundingClientRect().height
                    // The longest part of a row has no space to move in.
                    return height < part.parentElement!.getBoundingClientRect().height - 1 && height + Number.parseFloat(getComputedStyle(part).top) > innerHeight
                }).map(part => part.textContent!.trim().slice(0, 40)),
            }
        })
        expect.soft(count, `columns that stay in view at ${width} px`).toBeGreaterThan(0)
        expect.soft(high, `columns higher than the window at ${width} px`).toEqual([])
        await page.setViewportSize({ width, height: 639 })
        expect.soft(await body.locator('[data-essay-row] > *').evaluateAll(parts => parts.filter(part => getComputedStyle(part).position === 'sticky').length), `no column stays in a lower window at ${width} px`).toBe(0)
    }
})

test('code plates of an article have hard corners', async ({ page }) => {
    for (const route of [essay, '/research/order-book/']) {
        await page.goto(route)
        for (const plate of await page.getByRole('article').locator('pre').all()) await expect(plate).toHaveCSS('border-radius', '0px')
    }
})

test('formula styles are there when an article opens by a link', async ({ page }) => {
    await page.goto('/research/')
    await page.route(url => url.pathname.endsWith('.css'), async route => {
        await new Promise(resolve => setTimeout(resolve, 1500))
        await route.continue()
    })
    await page.getByRole('link', { name: /3D Without Canvas or WebGL/ }).first().click()
    // The list has the same title, so the heading must be in the article itself.
    await page.getByRole('article').filter({ has: page.locator('[data-article-body]') })
        .getByRole('heading', { name: '3D Without Canvas or WebGL' }).waitFor()
    const hasFormulaStyles = await page.evaluate(() => [...document.styleSheets].some(sheet =>
        [...sheet.cssRules].some(rule => rule instanceof CSSStyleRule && /\.katex(?![\w-])/.test(rule.selectorText))))
    expect(hasFormulaStyles).toBe(true)
})
