import { expect, type Page, type WebSocketRoute } from '@playwright/test'
import { test } from '../support/browser'

const LEVELS = 20
const SHOWN_LEVELS = 15
const MAX_SHIFT = 2
const CARDS = ['Best Bid', 'Best Ask', 'Spread', 'Order Imbalance']

type Level = [price: string, size: string]
type Pair = { stream: string; label: string; bids: Level[]; asks: Level[]; cards: string[] }

const levels = (best: number, step: number, decimals: number, size: string): Level[] =>
    Array.from({ length: LEVELS }, (_, index) => [(best + index * step).toFixed(decimals), size])

const xrp: Pair = {
    stream: 'xrpusdt', label: 'XRP/USDT',
    bids: levels(2.35, -0.0001, 4, '1500'), asks: levels(2.36, 0.0001, 4, '500'),
    cards: ['$2.3500', '$2.3600', '$0.0100', '50.00%'],
}
const bitcoin: Pair = {
    stream: 'btcusdt', label: 'BTC/USDT',
    bids: levels(93_000, -1, 2, '0.5'), asks: levels(93_050, 1, 2, '1.5'),
    cards: ['$93,000.00', '$93,050.00', '$50.0000', '-50.00%'],
}

/** The page talks to these false connections. Without connectToServer, nothing reaches Binance. */
async function openOrderBook(page: Page) {
    const sockets: WebSocketRoute[] = []
    const requests: string[] = []
    await page.routeWebSocket(/binance/, route => { sockets.push(route) })
    await page.route(/^https?:\/\/[^/]*binance/, route => {
        requests.push(route.request().url())
        return route.abort()
    })
    await page.goto('/research/order-book/')
    await page.evaluate(() => document.fonts.ready)
    return {
        requests,
        latest: () => sockets.at(-1),
        connected: (pair: Pair) => expect.poll(() => sockets.at(-1)?.url(), `the connection for ${pair.label}`)
            .toBe(`wss://stream.binance.com:9443/ws/${pair.stream}@depth20@100ms`),
        close: () => sockets.pop()!.close(),
        send: ({ bids, asks }: Pair) => sockets.at(-1)!.send(JSON.stringify({ bids, asks })),
    }
}

/** Each value is in one card of the display and in one card of the text. */
async function expectCards(page: Page, values: string[]) {
    for (const [index, label] of CARDS.entries()) {
        await expect(page.getByText(label, { exact: true }).locator('xpath=self::span/following-sibling::span'), label)
            .toHaveText([values[index], values[index]])
    }
}

async function expectBook(page: Page, pair: Pair) {
    await expectCards(page, pair.cards)
    const tables = page.getByRole('table').filter({ has: page.getByRole('columnheader', { name: 'Size' }) })
    await expect(tables).toHaveCount(2)
    for (const [index, best] of pair.cards.slice(0, 2).entries()) {
        await expect(tables.nth(index).getByRole('row')).toHaveCount(SHOWN_LEVELS + 1)
        await expect(tables.nth(index).getByText(best, { exact: true })).toBeVisible()
    }
}

/** The amounts stand at the right of their column, and the prices at the left. */
async function expectAlignment(page: Page) {
    const tables = page.getByRole('table').filter({ has: page.getByRole('columnheader', { name: 'Size' }) })
    for (const table of await tables.all()) {
        await expect(table.getByRole('columnheader', { name: 'Size' })).toHaveCSS('text-align', 'right')
        const [price, size] = await table.getByRole('row').nth(1).getByRole('cell').all()
        await expect(size, 'an amount').toHaveCSS('text-align', 'right')
        await expect(price, 'a price').toHaveCSS('text-align', 'left')
    }
}

/** The distance from the top of the document, which does not depend on the scroll position. */
const nextHeadingTop = (page: Page) => page.getByRole('heading', { name: 'Bids and asks', exact: true })
    .evaluate(heading => heading.getBoundingClientRect().top + scrollY)

for (const width of [1440, 390]) {
    test(`Refresh clears a live book without moving the layout at ${width}px @viewport-matrix`, async ({ page }) => {
        await page.setViewportSize({ width, height: 1000 })
        const book = await openOrderBook(page)
        await book.connected(xrp)
        const original = book.latest()
        book.send(xrp)
        await expectBook(page, xrp)
        const live = page.getByText('Live', { exact: true })
        await expect(live).toBeVisible()
        const before = await nextHeadingTop(page)

        await page.getByRole('button', { name: 'Refresh' }).click()
        await expect.poll(() => book.latest() !== original).toBe(true)
        await book.connected(xrp)
        const expectCleared = async () => {
            await expect(page.getByText('Connecting...', { exact: true })).toBeVisible()
            await expect(live).toBeHidden()
            await expectCards(page, CARDS.map(() => '–'))
            await expect(page.locator('td').filter({ hasText: /\$/ })).toHaveCount(0)
            expect(Math.abs(await nextHeadingTop(page) - before)).toBeLessThanOrEqual(MAX_SHIFT)
        }
        await expectCleared()
        book.latest()!.send('{}')
        await expectCleared()

        const fresh = {
            ...xrp,
            bids: levels(3.35, -0.0001, 4, '1500'), asks: levels(3.36, 0.0001, 4, '500'),
            cards: ['$3.3500', '$3.3600', '$0.0100', '50.00%'],
        }
        book.send(fresh)
        await expectBook(page, fresh)
        await expect(live).toBeVisible()
        expect(Math.abs(await nextHeadingTop(page) - before)).toBeLessThanOrEqual(MAX_SHIFT)
    })

    test(`Refresh keeps focus and the layout after a lost connection at ${width}px @viewport-matrix`, async ({ page }) => {
        await page.setViewportSize({ width, height: 1000 })
        const book = await openOrderBook(page)
        await book.connected(xrp)
        book.send(xrp)
        await expectBook(page, xrp)
        const before = await nextHeadingTop(page)
        await book.close()
        const message = page.getByText('Live prices are not available. Select Refresh to try again.')
        await expect(message).toBeVisible()
        const refresh = page.getByRole('button', { name: 'Refresh' })
        await refresh.press('Enter')
        await book.connected(xrp)
        await expect(message).toBeHidden()
        await expect(refresh).toBeFocused()
        await expectCards(page, CARDS.map(() => '–'))
        expect(Math.abs(await nextHeadingTop(page) - before)).toBeLessThanOrEqual(MAX_SHIFT)

        book.send(xrp)
        await expectBook(page, xrp)
        expect(Math.abs(await nextHeadingTop(page) - before)).toBeLessThanOrEqual(MAX_SHIFT)
    })

    test(`a change of the pair hides the old prices and keeps the menu and the layout at ${width}px @viewport-matrix`, async ({ page }, testInfo) => {
        await page.setViewportSize({ width, height: 1000 })
        const book = await openOrderBook(page)
        await book.connected(xrp)
        book.send(xrp)
        await expectBook(page, xrp)
        await expectAlignment(page)
        const before = await nextHeadingTop(page)

        const menu = page.getByRole('combobox')
        await expect(menu).toHaveText(xrp.label)
        await expect(menu).toHaveAccessibleName(`Trading pair ${xrp.label}`)
        const sameMenu = await menu.elementHandle()
        await menu.click()
        await page.getByRole('option', { name: bitcoin.label }).click()
        await book.connected(bitcoin)

        await expect(page.getByRole('listbox')).toHaveCount(0)
        await expectCards(page, CARDS.map(() => '–'))
        await expect(page.getByRole('main'), 'no price is left').not.toContainText(/\$\d/)
        await expect(page.getByText('Update ID')).toHaveCount(0)
        await expect(menu).toBeVisible()
        await expect(menu).toHaveText(bitcoin.label)
        await expect(menu).toHaveAccessibleName(`Trading pair ${bitcoin.label}`)
        await expect(menu).toBeFocused()
        expect(await menu.evaluate((element, old) => element === old, sameMenu), 'the menu is still the same element').toBe(true)
        const waiting = await nextHeadingTop(page)

        book.send(bitcoin)
        await expectBook(page, bitcoin)
        const after = await nextHeadingTop(page)

        testInfo.annotations.push({ type: 'top of the next heading', description: `first pair ${before}, no book ${waiting}, new pair ${after}` })
        expect.soft(Math.abs(waiting - before), `shift without a book, ${before} to ${waiting}`).toBeLessThanOrEqual(MAX_SHIFT)
        expect.soft(Math.abs(after - before), `shift with the new book, ${before} to ${after}`).toBeLessThanOrEqual(MAX_SHIFT)
        expect(book.requests, 'requests to Binance').toEqual([])
    })
}

test('the text below keeps its place when the first book arrives @viewport-matrix', async ({ page }) => {
    const { connected, send } = await openOrderBook(page)
    await connected(xrp)
    const next = page.getByRole('heading', { name: 'Bids and asks', exact: true })
    const before = (await next.boundingBox())!.y
    await send(xrp)
    await expectBook(page, xrp)
    expect(Math.abs((await next.boundingBox())!.y - before)).toBeLessThanOrEqual(1)
})
