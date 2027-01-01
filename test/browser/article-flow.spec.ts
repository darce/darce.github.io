import fs from 'node:fs'
import matter from 'gray-matter'
import sharp from 'sharp'
import { expect, test, type Page, type WebSocketRoute } from '@playwright/test'
import tokens from '../../design-tokens/portfolio.tokens.json'
import { buildItemPath } from '../../lib/routes'
import { articles } from '../support/content'
import { auditBrowser, changeTheme, expectCodeContrast, expectImagesReady, wcag, contrastRatio, paintedBackground, visibleTexts } from '../support/browser'
import { spacing, tokenPixels } from '../support/designTokens'

for (const { section, slug, file } of articles) {
    const { content, data } = matter(fs.readFileSync(file, 'utf8'))
    const sides = content.match(/<Side>/g)?.length ?? 0
    const drawings = content.match(/<Drawing\b/g)?.length ?? 0

    for (const width of [390, 1024, 1280, 1492, 1920]) {
        test(`${section}/${slug} at ${width}px @viewport-matrix`, async ({ page }) => {
            await page.setViewportSize({ width, height: 900 })
            await page.goto(buildItemPath(section, slug))
            await page.evaluate(() => document.fonts.ready)
            const body = page.locator('[data-article-body]')
            await expect(body).toHaveAttribute('data-article-layout', data.articleLayout)
            await expect(body.locator('[data-article-side]')).toHaveCount(sides)
            const figures = body.locator('figure[data-square-or-wider]')
            await expect(figures).toHaveCount(drawings)

            if (data.articleLayout === 'study') {
                expect(await body.locator('*').evaluateAll(elements =>
                    elements.some(element => getComputedStyle(element).position === 'sticky'))).toBe(false)
            }

            const canvas = (await body.boundingBox())!
            let edge: number | undefined
            for (const row of await body.locator('[data-article-row]:has(> [data-article-side])').all()) {
                const text = row.locator(':scope > :nth-last-child(2)')
                const side = row.locator(':scope > [data-article-side]')
                const prose = (await text.boundingBox())!
                const box = (await side.boundingBox())!
                if (width === 390) {
                    expect(prose.y + prose.height).toBeLessThanOrEqual(box.y)
                    for (const cell of [prose, box]) expect(Math.abs(cell.width - canvas.width)).toBeLessThanOrEqual(1)
                } else {
                    edge ??= box.x
                    expect(Math.abs(box.x - edge)).toBeLessThanOrEqual(1)
                    if (width >= 1280) expect(box.x).toBeGreaterThan(prose.x + prose.width)
                }

                const drawing = side.locator(':scope > figure[data-square-or-wider="true"]:only-child:not(:has(figcaption))')
                if (data.articleLayout === 'steps' && box.x > prose.x && await drawing.count()) {
                    await expect(side).toHaveCSS('position', 'sticky')
                    await row.evaluate(element => {
                        const row = element.getBoundingClientRect()
                        const side = element.lastElementChild!
                        const offset = parseFloat(getComputedStyle(side).top)
                        window.scrollBy({ top: row.top + (row.height - side.getBoundingClientRect().height) / 2 - offset, behavior: 'instant' })
                    })
                    await expect(drawing).toBeInViewport({ ratio: 0.99 })
                }
            }

            for (const block of await body.locator('[data-article-side] :is(pre, .math-display):visible').all()) {
                await expect(block).toHaveCSS('overflow-x', 'auto')
            }

            // Blocks beside a side need a visible gap, also inside a section.
            const gaps = await body.locator('[data-article-row] + [data-article-row]').evaluateAll(rows => rows.map(row =>
                row.getBoundingClientRect().top - row.previousElementSibling!.getBoundingClientRect().bottom))
            for (const gap of gaps) expect(gap).toBeGreaterThanOrEqual(tokenPixels(spacing['s-large']))

            const root = page.locator('body')
            await expect(root).toHaveAttribute('data-theme', /^(light|dark)$/)
            const start = await root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'
            for (const theme of [start, start === 'dark' ? 'light' : 'dark']) {
                if (theme !== start) await changeTheme(page)
                await expect(root).toHaveAttribute('data-theme', theme)
                await expectCodeContrast(body.locator('pre:visible > code'))
                expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
                for (const figure of await figures.all()) {
                    const visible = figure.locator('img:visible')
                    await expect(visible).toHaveCount(1)
                    expect((await visible.getAttribute('src'))!.endsWith('-dark.svg')).toBe(theme === 'dark')
                    const height = (await visible.boundingBox())!.height
                    expect(height).toBeLessThanOrEqual(page.viewportSize()!.height)
                    const button = figure.getByRole('button')
                    expect(Math.abs((await button.boundingBox())!.height - height)).toBeLessThanOrEqual(1)
                }
            }

            if (data.masthead && width >= 1280) {
                const image = page.getByRole('article').getByRole('img', { name: data.masthead.alt, exact: true })
                await expect(image).toHaveCount(1)
                await expectImagesReady(image)
                const box = (await image.boundingBox())!
                const ratio = await image.evaluate((img: HTMLImageElement) => img.naturalWidth / img.naturalHeight)
                expect(box.width / box.height).toBeCloseTo(ratio, 2)
                const limit = tokens.article.flow['maximum-image-height'].$value
                expect(limit.unit).toBe('rem')
                const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize))
                // The generated images have whole pixel dimensions, which can change the height by a fraction of a pixel.
                expect(Math.round(box.height)).toBeLessThanOrEqual(limit.value * rem)
            }
        })
    }
}

const research = articles.filter(({ section }) => section === 'research')
    .map(article => ({ ...article, layout: matter(fs.readFileSync(article.file, 'utf8')).data.articleLayout }))
const rotation = buildItemPath('research', 'rotation-matrices')

async function openArticle(page: Page, route: string) {
    await page.goto(route)
    await page.evaluate(() => document.fonts.ready)
    // The cards of the order book arrive after the page.
    await expect(page.locator('[data-article-side]:empty')).toHaveCount(0)
}

test('code plates of an article have hard corners', async ({ page }) => {
    for (const route of [rotation, buildItemPath('research', 'order-book')]) {
        await openArticle(page, route)
        const plates = page.getByRole('article').locator('pre')
        expect(await plates.count()).toBeGreaterThan(0)
        for (const plate of await plates.all()) await expect(plate).toHaveCSS('border-radius', '0px')
    }
})

test.describe('first line of a row', () => {
    test.use({ contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 1492, height: 900 } })

    for (const { slug } of research.filter(({ layout }) => layout === 'steps')) {
        test(`${slug}: each side starts at the capital letters and on one left edge @viewport-matrix`, async ({ page }) => {
            await openArticle(page, buildItemPath('research', slug))
            await page.addStyleTag({ content: '[data-article-side] { position: static !important; }' })
            await page.locator('[data-article-side] img:visible').evaluateAll(images => Promise.all((images as HTMLImageElement[]).map(image => {
                image.loading = 'eager'
                return image.decode()
            })))
            const sides = await page.locator('[data-article-side]').evaluateAll(elements => {
                const context = document.createElement('canvas').getContext('2d')!
                // The top of the capital letters on the first line of an element.
                const capitals = (element: Element) => {
                    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, node =>
                        /[^\s\u200b]/.test(node.textContent!) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP)
                    const text = walker.nextNode()!
                    const range = document.createRange()
                    range.setStart(text, 0)
                    range.setEnd(text, 1)
                    const box = range.getClientRects()[0]
                    const { fontStyle, fontWeight, fontSize, fontFamily } = getComputedStyle(text.parentElement!)
                    context.font = `${fontStyle} ${fontWeight} ${fontSize} ${fontFamily}`
                    const font = context.measureText('H')
                    const baseline = box.top + (box.height + font.fontBoundingBoxAscent - font.fontBoundingBoxDescent) / 2
                    return baseline - font.actualBoundingBoxAscent + scrollY
                }
                return elements.map(side => {
                    const content = side.firstElementChild!
                    const box = content.getBoundingClientRect()
                    const isLine = content.matches('p, ul, ol, blockquote, pre') || (content.matches('.math-display') && !content.querySelector('.mtable, .mfrac'))
                    return {
                        name: content.textContent!.slice(0, 40) || content.querySelector('img')?.alt.slice(0, 40) || 'cube',
                        prose: capitals(side.parentElement!.querySelector(':scope > :nth-last-child(2)')!),
                        // A card starts at its border.
                        line: isLine ? capitals(content.querySelector('.katex-html') ?? content) : content.matches('.rt-Card') ? box.top + scrollY : null,
                        left: box.left, width: box.width, bottom: box.bottom + scrollY,
                    }
                })
            })
            expect(sides.length).toBeGreaterThan(0)
            const { data, info } = await sharp(await page.screenshot({ fullPage: true })).removeAlpha().raw().toBuffer({ resolveWithObject: true })
            const pixel = (x: number, y: number) => data.subarray((y * info.width + x) * 3, (y * info.width + x) * 3 + 3)
            for (const { name, prose, line, left, width, bottom } of sides) {
                let top = line
                const paper = pixel(Math.floor(left) - 8, Math.floor(prose))
                for (let y = Math.floor(prose) - 12; top === null && y < bottom; y++) {
                    for (let x = Math.floor(left); x < left + width; x++) {
                        if (pixel(x, y).reduce((sum, value, index) => sum + Math.abs(value - paper[index]), 0) > 90) { top = y; break }
                    }
                }
                expect(top, `${name}: no content`).not.toBeNull()
                expect.soft(Math.abs(top! - prose), `${name}: ${top} beside capital letters at ${prose}`).toBeLessThanOrEqual(2)
                // KaTeX has blank space of up to 3 px before its first glyph.
                expect.soft(Math.abs(left - sides[0].left), `${name}: left edge`).toBeLessThanOrEqual(3)
            }
        })
    }
})

for (const { slug } of research) {
    test(`${slug}: accessibility audit in both themes`, async ({ page }) => {
        await openArticle(page, buildItemPath('research', slug))
        await auditBrowser(page)
        await changeTheme(page)
        await auditBrowser(page)
    })

    for (const width of [390, 1025, 1280]) {
        test(`${slug}: text at 200 % stays complete at ${width}px @viewport-matrix`, async ({ page }) => {
            await page.setViewportSize({ width, height: 900 })
            await openArticle(page, buildItemPath('research', slug))
            const size = () => page.locator('article p').first().evaluate(element => parseFloat(getComputedStyle(element).fontSize))
            const before = await size()
            await page.addStyleTag({ content: 'html { font-size: 200%; }' })
            expect(await size()).toBeCloseTo(before * 2)
            for (const side of await page.locator('[data-article-side]').all()) {
                const inset = await side.evaluate(element =>
                    element.getBoundingClientRect().left - element.parentElement!.getBoundingClientRect().left)
                expect(Math.abs(inset)).toBeLessThanOrEqual(1)
            }
            expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)

            const faults = await page.evaluate(() => {
                const found: string[] = []
                const label = (element: Element) => `${element.tagName} ${element.textContent!.trim().slice(0, 40)}`
                const scrolls = (element: Element | null): boolean => !!element && element !== document.body
                    && (/auto|scroll/.test(getComputedStyle(element).overflowX) || scrolls(element.parentElement))
                const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
                for (let text = walker.nextNode(); text; text = walker.nextNode()) {
                    const parent = text.parentElement!
                    if (!text.textContent!.trim() || !parent.checkVisibility() || parent.closest('.katex-mathml, noscript, [class*="skip"]') || scrolls(parent)) continue
                    const range = document.createRange()
                    range.selectNodeContents(text)
                    for (const box of range.getClientRects()) {
                        if (box.width && (box.right > innerWidth + 1 || box.left < -1)) { found.push(`cut off: ${label(parent)}`); break }
                    }
                }
                const overlap = (a: Element, b: Element) => {
                    const [first, second] = [a.getBoundingClientRect(), b.getBoundingClientRect()]
                    return Math.min(first.right, second.right) - Math.max(first.left, second.left) > 1
                        && Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top) > 1
                }
                const groups = ['#primary-navigation', '#primary-navigation ul', 'article', '[data-article-body] *:not(p, pre, pre *, .math-display, .math-display *, figure, figure *, .math-inline, .math-inline *)']
                for (const parent of document.querySelectorAll(groups.join())) {
                    const blocks = [...parent.children].filter(child => child.checkVisibility() && getComputedStyle(child).display !== 'inline')
                    blocks.forEach((block, index) => blocks.slice(index + 1).forEach(next => {
                        if (overlap(block, next)) found.push(`overlap: ${label(block)} / ${label(next)}`)
                    }))
                }
                for (const cell of document.querySelectorAll('article table :is(th, td)')) {
                    if (cell.scrollWidth > cell.clientWidth + 1) found.push(`table: ${label(cell)}`)
                }
                return found
            })
            expect(faults).toEqual([])
        })
    }
}

test('a long code line scrolls with the keyboard', async ({ page }) => {
    await openArticle(page, rotation)
    const code = page.locator('[data-article-body] pre').first()
    await code.locator('code').evaluate(element => { element.textContent = 'x'.repeat(500) })
    await expect.poll(() => code.evaluate(element => element.scrollWidth - element.clientWidth)).toBeGreaterThan(80)
    await code.focus()
    await expect(code).toBeFocused()
    const left = () => code.evaluate(element => element.scrollLeft)
    await page.keyboard.press('ArrowRight')
    expect(await left()).toBeGreaterThan(0)
    await expect(code).not.toHaveCSS('outline-style', 'none')
    await page.keyboard.press('End')
    expect(await code.evaluate(element => element.scrollWidth - element.clientWidth - element.scrollLeft)).toBeLessThanOrEqual(1)
    await page.keyboard.press('Home')
    expect(await left()).toBe(0)
})

test('a drawing that stays in view is complete in a low window and covers nothing @viewport-matrix', async ({ page }) => {
    await page.setViewportSize({ width: 1492, height: 500 })
    let sticky = 0
    for (const { slug } of research.filter(({ layout }) => layout === 'steps')) {
        await openArticle(page, buildItemPath('research', slug))
        for (const side of await page.locator('[data-article-side]').all()) {
            if (await side.evaluate(element => getComputedStyle(element).position) !== 'sticky') continue
            sticky++
            for (const place of [0, 0.5, 1]) {
                const state = await side.evaluate((element, place) => {
                    const row = element.parentElement!
                    const offset = parseFloat(getComputedStyle(element).top)
                    const travel = row.getBoundingClientRect().height - element.getBoundingClientRect().height
                    window.scrollBy({ top: row.getBoundingClientRect().top - offset + travel * place, behavior: 'instant' })
                    const box = element.getBoundingClientRect()
                    const covered = [...document.querySelectorAll('header, nav, [data-article-body] :is(p, pre, h2, h3, h4, img)')].filter(other => {
                        const it = other.getBoundingClientRect()
                        return !element.contains(other) && it.width && it.left < box.right - 1 && it.right > box.left + 1 && it.top < box.bottom - 1 && it.bottom > box.top + 1
                    })
                    return { top: box.top, bottom: box.bottom, covered: covered.map(other => other.textContent!.slice(0, 40)) }
                }, place)
                expect.soft(state.covered, slug).toEqual([])
                expect.soft(state.top, slug).toBeGreaterThanOrEqual(0)
                expect.soft(state.bottom, slug).toBeLessThanOrEqual(500)
            }
        }
    }
    expect(sticky).toBeGreaterThan(0)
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

test('text, cube vertices and card borders print with enough contrast from the dark theme', async ({ page }) => {
    for (const path of ['/', '/work/', '/research/', '/about/', '/privacy/', '/no-such-page/']) {
        await page.goto(path)
        const body = page.locator('body')
        if (await body.getAttribute('data-theme') !== 'dark') await changeTheme(page)
        await expect(body).toHaveAttribute('data-theme', 'dark')
        await page.emulateMedia({ media: 'print' })
        const paper = await paintedBackground(page.locator('main'))
        const texts = await visibleTexts(page.locator('header, main'))
        expect(texts.length).toBeGreaterThan(0)
        for (const { text, color } of texts) {
            expect.soft(contrastRatio(color, paper), `${path} ${text}`).toBeGreaterThanOrEqual(wcag.textContrast)
        }
        const vertices = await page.locator('[data-vertex-id]:visible').evaluateAll(elements => elements.map(element => {
            const { backgroundColor, mixBlendMode } = getComputedStyle(element)
            return { backgroundColor, mixBlendMode }
        }))
        expect(vertices.length, path).toBeGreaterThan(0)
        for (const vertex of vertices) {
            expect.soft(vertex.mixBlendMode, path).not.toBe('screen')
            expect.soft(contrastRatio(vertex.backgroundColor, paper), path).toBeGreaterThanOrEqual(wcag.graphicContrast)
        }
        if (path === '/' || path === '/work/') {
            const card = page.locator('main a[href^="/projects/"]').first()
            await expect(card).toHaveCSS('border-top-style', 'solid')
            const border = await card.evaluate(element => getComputedStyle(element).borderTopColor)
            expect.soft(contrastRatio(border, paper), path).toBeGreaterThanOrEqual(wcag.graphicContrast)
        }
        await page.emulateMedia({ media: 'screen' })
    }

    await page.goto('/projects/photoshelter/')
    const buttons = page.locator('article video + button')
    await expect(buttons.first()).toBeVisible()
    await page.emulateMedia({ media: 'print' })
    for (const button of await buttons.all()) await expect(button).toBeHidden()
})

test('print from the dark theme shows light drawings, dark text and the complete code', async ({ page }) => {
    await openArticle(page, rotation)
    if (await page.locator('body').getAttribute('data-theme') !== 'dark') await changeTheme(page)
    await expect(page.locator('body')).toHaveAttribute('data-theme', 'dark')
    await page.emulateMedia({ media: 'print' })
    await expect(page.locator('article [data-vertex-id]').first()).toHaveCSS('print-color-adjust', 'exact')
    const link = page.locator('article a[href^="http"]:not([class])').first()
    expect(await link.evaluate(element => getComputedStyle(element, '::after').printColorAdjust)).toBe('exact')
    const drawings = page.locator('[data-article-body] figure[data-square-or-wider]')
    expect(await drawings.count()).toBeGreaterThan(0)
    for (const drawing of await drawings.all()) {
        await expect(drawing.locator('img:visible')).toHaveCount(1)
        await expect(drawing.locator('img:visible')).not.toHaveAttribute('src', /-dark\.svg$/)
    }
    const colors = await page.locator('article').evaluate(element => [element, element.querySelector('p')!, element.querySelector('pre')!]
        .map(part => getComputedStyle(part)).map(({ color, backgroundColor }) => ({ color, backgroundColor })))
    for (const { color } of colors) expect(contrastRatio(color, colors[0].backgroundColor)).toBeGreaterThanOrEqual(wcag.textContrast)
    const code = await page.locator('article pre').evaluateAll(blocks => blocks.map(block => ({
        hidden: block.scrollWidth - block.clientWidth, height: block.checkVisibility() ? block.getBoundingClientRect().height : 0,
    })))
    for (const { hidden, height } of code) {
        expect(hidden).toBeLessThanOrEqual(1)
        expect(height).toBeGreaterThan(0)
    }
})

test('the site name and order book print in dark ink from the dark theme', async ({ page }) => {
    const levels = (price: number, step: number, size: string) =>
        Array.from({ length: 20 }, (_, i) => [(price + i * step).toFixed(4), size])
    const book = { bids: levels(2.35, -0.0001, '1500'), asks: levels(2.36, 0.0001, '500') }
    const sockets: WebSocketRoute[] = []
    await page.routeWebSocket(/binance/, socket => { sockets.push(socket) })
    await openArticle(page, buildItemPath('research', 'order-book'))
    await expect.poll(() => sockets.length).toBeGreaterThan(0)
    sockets.at(-1)!.send(JSON.stringify(book))
    const body = page.locator('body')
    if (await body.getAttribute('data-theme') !== 'dark') await changeTheme(page)
    await expect(body).toHaveAttribute('data-theme', 'dark')
    await page.emulateMedia({ media: 'print' })
    await expect(page.locator('header h1')).toBeVisible()
    await expect(page.locator('nav:visible, #site-footer:visible, header button:visible')).toHaveCount(0)
    const depth = page.getByRole('heading', { name: 'Order Book Depth' })
    await expect(depth).toBeVisible()
    await expect(page.locator('article section > div').filter({ has: depth })).toHaveCSS('min-height', '0px')
    await expect(page.getByRole('cell', { name: '$2.3500', exact: true })).toBeVisible()
    await expect(page.locator('article .rt-Badge')).toBeVisible()

    const paper = await page.locator('article').evaluate(element => getComputedStyle(element).backgroundColor)
    for (const name of ['bidBar', 'askBar']) {
        const bars = await page.locator(`[class*="${name}"]`).evaluateAll(elements => elements.map(element => {
            const { borderBottomStyle, borderBottomColor } = getComputedStyle(element)
            return { borderBottomStyle, borderBottomColor }
        }))
        expect(bars.length).toBeGreaterThan(0)
        for (const bar of bars) {
            expect(bar.borderBottomStyle).toBe('solid')
            expect(contrastRatio(bar.borderBottomColor, paper)).toBeGreaterThanOrEqual(wcag.graphicContrast)
        }
    }
    const cards = page.locator('[class*="metricCard"]')
    await expect(cards).toHaveCount(8)
    for (const card of await cards.all()) await expect(card).toHaveCSS('break-inside', 'avoid')

    const texts = await visibleTexts(page.locator('header, article'))
    expect(texts.length).toBeGreaterThan(0)
    for (const { text, color } of texts) {
        expect.soft(contrastRatio(color, paper), text).toBeGreaterThanOrEqual(wcag.textContrast)
    }

    await sockets.at(-1)!.close()
    const message = page.getByText('Live prices are not available. Select Refresh to try again.')
    await expect(message).toBeVisible()
    await expect(message.locator('+ div')).toHaveCSS('display', 'none')
    const heading = page.getByRole('heading', { name: 'Bids and asks', exact: true })
    const bottom = await message.evaluate(element => element.getBoundingClientRect().bottom)
    expect(await heading.evaluate(element => element.getBoundingClientRect().top) - bottom).toBeLessThan(150)
})

test('drawings keep their gap in one column and formulas print at the same size', async ({ page }) => {
    await page.setViewportSize({ width: 718, height: 900 })
    await openArticle(page, rotation)
    const body = page.locator('[data-article-body]')
    const drawings = body.locator('[data-article-side] > figure[data-square-or-wider]:first-child')

    async function expectDrawingGaps() {
        const gaps = await drawings.evaluateAll(figures => figures.map(figure => {
            const text = figure.parentElement!.previousElementSibling!
            return figure.getBoundingClientRect().top - text.getBoundingClientRect().bottom
        }))
        expect(gaps.length).toBeGreaterThan(0)
        for (const gap of gaps) expect(gap).toBeGreaterThanOrEqual(tokenPixels(spacing['s-medium']) - 0.5)
    }

    await page.emulateMedia({ media: 'print' })
    await expectDrawingGaps()
    const inlineSize = await body.locator('p .math-inline .katex').first().evaluate(element => getComputedStyle(element).fontSize)
    await expect(body.locator('.math-display .katex').first()).toHaveCSS('font-size', inlineSize)

    await page.emulateMedia({ media: 'screen' })
    await expectDrawingGaps()
})
