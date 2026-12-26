import { expect, test, type Page, type WebSocketRoute } from '@playwright/test'
import { changeTheme, contrastRatio, wcag } from '../support/browser'

type Level = [price: string, size: string]
type Book = { bids: Level[]; asks: Level[] }

const LEVELS = 20
const CHART_LEVELS = 15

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
}

/** The page talks to this fixed book. Without connectToServer, nothing reaches Binance. */
async function openOrderBook(page: Page) {
    let socket: WebSocketRoute | undefined
    await page.routeWebSocket(/binance/, route => { socket = route })
    await page.goto('/research/order-book/')
    await expect.poll(() => socket?.url()).toBe('wss://stream.binance.com:9443/ws/xrpusdt@depth20@100ms')
    let lastUpdateId = 0
    return async (book: Book) => {
        socket!.send(JSON.stringify({ lastUpdateId: ++lastUpdateId, ...book }))
        await expect(page.getByText(`Update ID: ${lastUpdateId}`, { exact: false })).toBeVisible()
    }
}

const depthChart = (page: Page) => page.getByRole('heading', { name: 'Order Book Depth' }).locator('xpath=following-sibling::*[1]')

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

/** The lowest contrast of the amounts against each pixel that is painted behind them. */
async function lowestAmountContrast(page: Page) {
    const chart = depthChart(page)
    await chart.scrollIntoViewIfNeeded()
    const amounts = await chart.evaluate(element => {
        const origin = element.getBoundingClientRect()
        return [...element.querySelectorAll('*')].filter(node => !node.children.length && /^[\d.,]+[KMBT]?$/.test(node.textContent!)).map(node => {
            const range = document.createRange()
            range.selectNodeContents(node)
            const box = range.getBoundingClientRect()
            let opacity = 1
            for (let parent: Element | null = node; parent; parent = parent.parentElement) opacity *= Number(getComputedStyle(parent).opacity)
            return { color: getComputedStyle(node).color, opacity, x: box.x - origin.x, y: box.y - origin.y, width: box.width, height: box.height }
        })
    })
    const hidden = await page.addStyleTag({ content: '* { color: transparent !important; -webkit-text-fill-color: transparent !important; }' })
    const image = (await chart.screenshot({ animations: 'disabled', scale: 'css' })).toString('base64')
    await hidden.evaluate(element => (element as HTMLStyleElement).remove())
    const pairs = await page.evaluate(async ({ image, amounts }) => {
        const bytes = Uint8Array.from(atob(image), character => character.charCodeAt(0))
        const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
        const context = canvas.getContext('2d')!
        context.drawImage(bitmap, 0, 0)
        const pairs = new Map<string, [string, string]>()
        for (const { color, opacity, x, y, width, height } of amounts) {
            const [red, green, blue] = color.match(/[\d.]+/g)!.map(Number)
            // Only the part of the text that is in the picture has pixels behind it.
            const left = Math.max(0, Math.round(x)), top = Math.max(0, Math.round(y))
            const { data } = context.getImageData(left, top, Math.max(1, Math.round(width)), Math.max(1, Math.round(height)))
            for (let index = 0; index < data.length; index += 4) {
                if (data[index + 3] === 0) continue
                const behind = [data[index], data[index + 1], data[index + 2]]
                const front = [red, green, blue].map((channel, position) => channel * opacity + behind[position] * (1 - opacity))
                const pair: [string, string] = [`rgb(${front.join(', ')})`, `rgb(${behind.join(', ')})`]
                pairs.set(pair.join(), pair)
            }
        }
        return [...pairs.values()]
    }, { image, amounts })
    expect(pairs.length, 'the picture shows a bar and the background').toBeGreaterThan(1)
    return Math.min(...pairs.map(([front, behind]) => contrastRatio(front, behind)))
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
                expect(chartRows).toHaveLength(CHART_LEVELS)
                expect(chartRows.flatMap(row => row.amounts)).toHaveLength(CHART_LEVELS + Math.min(CHART_LEVELS, book.asks.length))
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

            const contrast = await lowestAmountContrast(page)
            testInfo.annotations.push({ type: 'lowest contrast', description: contrast.toFixed(2) })
            expect(contrast).toBeGreaterThanOrEqual(wcag.textContrast)
        })
    }
}
