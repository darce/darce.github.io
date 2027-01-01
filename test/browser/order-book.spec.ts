import { expect, test, type Locator, type Page, type WebSocketRoute } from '@playwright/test'
import { changeTheme, contrastRatio, wcag } from '../support/browser'

type Level = [price: string, size: string]
type Book = { bids: Level[]; asks: Level[] }

const LEVELS = 20
const SHOWN_LEVELS = 15

/** Prices of bitcoin, the widest in the menu. One order is a million times larger than the others. */
function hugeOrderBook(size: number, asks = LEVELS): Book {
    const levels = (length: number, start: number, step: number, hugeIndex: number): Level[] => Array.from({ length }, (_, index) =>
        [(start + index * step).toFixed(2), String(index === hugeIndex ? size * 1_000_000 : size)])
    return { bids: levels(LEVELS, 93_000, -1, 3), asks: levels(asks, 93_050, 1, -1) }
}

const books: Record<string, Book> = {
    'one huge order': hugeOrderBook(1.234567),
    'long small amounts': hugeOrderBook(0.001234),
    'fewer asks than bids': hugeOrderBook(1.234567, 4),
    'many digits': hugeOrderBook(12345.12345678),
}

/** The page talks to this fixed book. Without connectToServer, nothing reaches Binance. */
async function openOrderBook(page: Page) {
    let socket: WebSocketRoute | undefined
    await page.routeWebSocket(/binance/, route => { socket = route })
    await page.goto('/research/order-book/')
    await expect.poll(() => socket?.url()).toBe('wss://stream.binance.com:9443/ws/xrpusdt@depth20@100ms')
    return async (book: Book) => {
        socket!.send(JSON.stringify(book))
        const firstSize = Number(book.bids[0][1]).toLocaleString('en-US', {
            minimumFractionDigits: 4, maximumFractionDigits: 20,
        })
        await expect(page.getByRole('table').filter({ has: page.getByRole('columnheader', { name: 'Size' }) })
            .first().getByRole('row').nth(1).getByRole('cell').last()).toHaveText(firstSize)
    }
}

test('a close before the first book replaces the loading text', async ({ page }) => {
    await page.routeWebSocket(/binance/, socket => socket.close())
    await page.goto('/research/order-book/')
    const message = 'Live prices are not available. Reload the page to try again.'
    const status = page.getByRole('status').filter({ hasText: message })
    await expect(status).toBeVisible()
    await expect(page.getByText('Loading order book data...')).toHaveCount(0)
    const next = page.getByRole('heading', { name: 'Bids and asks', exact: true })
    const bottom = await status.evaluate(element => element.getBoundingClientRect().bottom)
    expect(await next.evaluate(element => element.getBoundingClientRect().top) - bottom).toBeLessThan(400)
})

const depthChart = (page: Page) => page.getByRole('heading', { name: 'Order Book Depth' }).locator('xpath=following-sibling::*[1]')

const bars = (page: Page) => depthChart(page).locator('[class*="bidBar"], [class*="askBar"]')

for (const theme of ['light', 'dark'] as const) {
    test(`each depth bar has a visible lower line in the ${theme} theme`, async ({ page }) => {
        const send = await openOrderBook(page)
        await send(hugeOrderBook(1))
        await expect(page.locator('body')).toHaveAttribute('data-theme', /^(light|dark)$/)
        if (await page.locator('body').getAttribute('data-theme') !== theme) await changeTheme(page)

        const background = await depthChart(page).evaluate(chart => {
            // Radix paints a translucent panel over the page on the card’s pseudo-element.
            const context = new OffscreenCanvas(1, 1).getContext('2d')!
            const card = chart.closest('.rt-Card')!
            const layers = [getComputedStyle(card, '::before').backgroundColor]
            for (let node: Element | null = card; node; node = node.parentElement) {
                layers.push(getComputedStyle(node).backgroundColor)
            }
            for (const color of layers.reverse()) {
                context.fillStyle = color
                context.fillRect(0, 0, 1, 1)
            }
            const [red, green, blue] = context.getImageData(0, 0, 1, 1).data
            return `rgb(${red}, ${green}, ${blue})`
        })
        const lines = await bars(page).evaluateAll(elements => elements.map(element => {
            const { borderBottomStyle, borderBottomColor } = getComputedStyle(element)
            return { borderBottomStyle, borderBottomColor }
        }))
        expect(lines).toHaveLength(2 * SHOWN_LEVELS)
        for (const line of lines) {
            expect(line.borderBottomStyle).toBe('solid')
            expect(contrastRatio(line.borderBottomColor, background)).toBeGreaterThanOrEqual(wcag.graphicContrast)
        }
    })
}

test('forced colors preserve the width and lower line of each depth bar', async ({ page }) => {
    const send = await openOrderBook(page)
    const book = hugeOrderBook(1)
    for (const level of [...book.bids, ...book.asks]) level[1] = '1'
    await send(book)
    await page.emulateMedia({ forcedColors: 'active' })
    const lines = await bars(page).evaluateAll(elements => elements.map(element => {
        const { borderBottomStyle, borderBottomWidth } = getComputedStyle(element)
        return {
            borderBottomStyle, borderBottomWidth,
            width: element.getBoundingClientRect().width,
            fullWidth: element.parentElement!.getBoundingClientRect().width,
        }
    }))
    expect(lines).toHaveLength(2 * SHOWN_LEVELS)
    for (const line of lines) {
        expect(line.borderBottomStyle).toBe('solid')
        expect(line.borderBottomWidth).toBe('2px')
        expect(line.width).toBeGreaterThan(0)
        expect(line.width).toBe(line.fullWidth)
    }
})

/** Measure the text itself: a box can be small while its text runs out of it. */
const measure = (page: Page) => depthChart(page).evaluate(chart => [...chart.children].map(row => {
    const amounts: Array<{ text: string; lines: number; box: DOMRect; cell: DOMRect }> = []
    const prices: Array<{ text: string; lines: number; box: DOMRect; column: DOMRect }> = []
    const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT)
    const texts = new Map<HTMLElement, string>()
    for (let node = walker.nextNode(); node; node = walker.nextNode()) texts.set(node.parentElement!, node.parentElement!.textContent!)
    for (const [element, text] of texts) {
        const range = document.createRange()
        range.selectNodeContents(element)
        const lines = new Set([...range.getClientRects()].map(rect => Math.round(rect.top))).size
        const box = range.getBoundingClientRect().toJSON()
        const parent = element.parentElement!.getBoundingClientRect().toJSON()
        if (text.startsWith('$')) prices.push({ text, lines, box, column: parent })
        else if (/\d/.test(text)) amounts.push({ text, lines, box, cell: parent })
    }
    return { amounts, prices }
}))

const AMOUNT = '^[\\d.,]+[KMBT]?$'
const PRICE = '^\\$[\\d.,]+$'

/** The lowest contrast of the matching texts against each pixel that is painted behind them. */
async function lowestContrast(area: Locator, pattern: string) {
    const page = area.page()
    await area.scrollIntoViewIfNeeded()
    const texts = await area.evaluate((element, pattern) => {
        const origin = element.getBoundingClientRect()
        return [...element.querySelectorAll('*')].filter(node => !node.children.length && new RegExp(pattern).test(node.textContent!)).map(node => {
            const range = document.createRange()
            range.selectNodeContents(node)
            const box = range.getBoundingClientRect()
            let opacity = 1
            for (let parent: Element | null = node; parent; parent = parent.parentElement) opacity *= Number(getComputedStyle(parent).opacity)
            return { color: getComputedStyle(node).color, opacity, x: box.x - origin.x, y: box.y - origin.y, width: box.width, height: box.height }
        })
    }, pattern)
    expect(texts.length, `texts that match ${pattern}`).toBeGreaterThan(0)
    const hidden = await page.addStyleTag({ content: '* { color: transparent !important; -webkit-text-fill-color: transparent !important; }' })
    const image = (await area.screenshot({ animations: 'disabled', scale: 'css' })).toString('base64')
    await hidden.evaluate(element => (element as HTMLStyleElement).remove())
    const pairs = await page.evaluate(async ({ image, texts }) => {
        const bytes = Uint8Array.from(atob(image), character => character.charCodeAt(0))
        const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
        const context = canvas.getContext('2d')!
        context.drawImage(bitmap, 0, 0)
        const pairs = new Map<string, [string, string]>()
        for (const { color, opacity, x, y, width, height } of texts) {
            const [red, green, blue, alpha = 1] = color.match(/[\d.]+/g)!.map(Number)
            const cover = alpha * opacity
            // Only the part of the text that is in the picture has pixels behind it.
            const left = Math.max(0, Math.round(x)), top = Math.max(0, Math.round(y))
            const { data } = context.getImageData(left, top, Math.max(1, Math.round(width)), Math.max(1, Math.round(height)))
            for (let index = 0; index < data.length; index += 4) {
                if (data[index + 3] === 0) continue
                const behind = [data[index], data[index + 1], data[index + 2]]
                const front = [red, green, blue].map((channel, position) => channel * cover + behind[position] * (1 - cover))
                const pair: [string, string] = [`rgb(${front.join(', ')})`, `rgb(${behind.join(', ')})`]
                pairs.set(pair.join(), pair)
            }
        }
        return [...pairs.values()]
    }, { image, texts })
    return { colors: pairs.length, lowest: Math.min(...pairs.map(([front, behind]) => contrastRatio(front, behind))) }
}

for (const width of [320, 390, 1440]) {
    for (const theme of ['light', 'dark'] as const) {
        test(`depth chart keeps its numbers readable next to a huge order at ${width}px in ${theme} @viewport-matrix`, async ({ page }, testInfo) => {
            await page.setViewportSize({ width, height: 1000 })
            const send = await openOrderBook(page)
            await page.evaluate(() => document.fonts.ready)
            await expect(page.locator('body')).toHaveAttribute('data-theme', /^(light|dark)$/)
            if (await page.locator('body').getAttribute('data-theme') !== theme) await changeTheme(page)

            for (const [name, book] of Object.entries(books)) {
                await send(book)
                const chartRows = await measure(page)
                expect(chartRows).toHaveLength(SHOWN_LEVELS)
                expect(chartRows.flatMap(row => row.amounts)).toHaveLength(SHOWN_LEVELS + Math.min(SHOWN_LEVELS, book.asks.length))
                const edges = new Set<number>()
                for (const { amounts, prices } of chartRows) {
                    for (const { text, lines, box, cell } of amounts) {
                        const label = `${name}: ${text}`
                        expect.soft(lines, `${label} is on one line`).toBe(1)
                        expect.soft(box.left, `${label} starts inside its cell`).toBeGreaterThanOrEqual(cell.left - 0.5)
                        expect.soft(box.right, `${label} ends inside its cell`).toBeLessThanOrEqual(cell.right + 0.5)
                        for (const price of prices) {
                            const apart = box.right <= price.box.left || box.left >= price.box.right
                                || box.bottom <= price.box.top || box.top >= price.box.bottom
                            expect.soft(apart, `${label} does not cover ${price.text}`).toBe(true)
                        }
                    }
                    for (const { text, lines, column } of prices) {
                        expect.soft(lines, `${name}: ${text} is on one line`).toBe(1)
                        edges.add(Math.round(column.left * 10) / 10)
                    }
                }
                expect.soft([...edges], `${name}: the price column has one left edge`).toHaveLength(1)
                expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${name}: no horizontal overflow`).toBeLessThanOrEqual(0)
            }

            await expect.soft(depthChart(page).locator('.undefined'), 'each class of the chart is in the style sheet').toHaveCount(0)

            const tables = page.getByRole('table').filter({ has: page.getByRole('columnheader', { name: 'Size' }) })
            await expect(tables).toHaveCount(2)
            for (const table of await tables.all()) {
                await expect.soft(table.getByRole('row')).toHaveCount(SHOWN_LEVELS + 1)
                expect.soft(await table.evaluate(element => element.scrollWidth - element.closest('.rt-TableRoot')!.clientWidth), 'the table fits in its card').toBeLessThanOrEqual(0)
            }
            const splitPrices = await tables.getByText(/^\$[\d.,]+$/).evaluateAll(prices => prices.filter(price => {
                const range = document.createRange()
                range.selectNodeContents(price)
                return new Set([...range.getClientRects()].map(rect => Math.round(rect.top))).size > 1
            }).length)
            expect.soft(splitPrices, 'prices of the table on more than one line').toBe(0)
            const bestBids = page.getByText('Best Bid', { exact: true }).locator('..')
            await expect(bestBids, 'one card in the display and one in the text').toHaveCount(2)
            const contrasts = {
                'best bid in the display': await lowestContrast(bestBids.first(), PRICE),
                'best bid in the text': await lowestContrast(bestBids.last(), PRICE),
                'chart amounts': await lowestContrast(depthChart(page), AMOUNT),
                'chart prices': await lowestContrast(depthChart(page), PRICE),
                'bid prices in the table': await lowestContrast(tables.first(), PRICE),
                'ask prices in the table': await lowestContrast(tables.last(), PRICE),
            }
            expect(contrasts['chart amounts'].colors, 'the picture shows a bar and the background').toBeGreaterThan(1)
            for (const [name, { lowest }] of Object.entries(contrasts)) {
                testInfo.annotations.push({ type: 'lowest contrast', description: `${name}: ${lowest.toFixed(3)}` })
                expect.soft(lowest, name).toBeGreaterThanOrEqual(wcag.textContrast)
            }
        })
    }
}
