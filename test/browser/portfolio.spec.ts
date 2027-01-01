import fs from 'node:fs'
import matter from 'gray-matter'
import { expect, test } from '@playwright/test'
import { buildItemPath, resolveNavPath } from '../../lib/routes'
import { articles } from '../support/content'
import { breakpoints, spacing, themes, tokenPixels, typography } from '../support/designTokens'
import { auditBrowser, changeTheme, contrastRatio, cssColor, expectMinimumHitTarget, paintedBackground, primaryNavigation, themeButton, wcag } from '../support/browser'

const projects = articles.filter(article => article.section === 'projects')
const workRoute = resolveNavPath(buildItemPath(projects[0].section, projects[0].slug))
const orderedThemes = [themes.dark, themes.default]

test('index spacing, navigation targets, themes, and keyboard return paths use the rendered system', async ({ page }) => {
    await page.goto(workRoute)
    const main = page.getByRole('main')
    const intro = main.getByRole('heading', { level: 2 }).first()
    const [introBox, mainBox] = await Promise.all([intro.boundingBox(), main.boundingBox()])
    const token = page.viewportSize()!.width <= tokenPixels(breakpoints.tabletMax) ? spacing['s-large'] : spacing['s-x-large']
    expect(introBox!.x - mainBox!.x).toBe(tokenPixels(token))

    for (const palette of orderedThemes) {
        await expect.poll(() => page.getByRole('banner').getByRole('heading', { level: 1 }).evaluate(element => getComputedStyle(element).color)).toBe(await cssColor(page, palette.header))
        await expect.poll(async () => contrastRatio(
            await main.evaluate(element => getComputedStyle(element).color), await paintedBackground(main),
        )).toBeGreaterThanOrEqual(wcag.textContrast)
        const primary = primaryNavigation(page)
        for (const target of await primary.getByRole('link').all()) await expectMinimumHitTarget(target)
        await expectMinimumHitTarget(themeButton(page))
        for (const link of await page.getByRole('contentinfo').getByRole('link').all()) await expectMinimumHitTarget(link)
        await auditBrowser(page)
        await changeTheme(page)
    }

    // The first keyboard action reaches the real skip link and moves focus into main.
    await page.reload()
    await page.keyboard.press('Tab')
    const focusedHref = await page.evaluate(() => document.activeElement?.getAttribute('href'))
    expect(focusedHref).toBe(`#${await main.getAttribute('id')}`)
    await page.keyboard.press('Enter')
    await expect(main).toBeFocused()

    const topic = page.getByRole('navigation').filter({ has: page.locator('a[href^="#"]') }).getByRole('link').first()
    await expectMinimumHitTarget(topic)
    const topicTarget = page.locator((await topic.getAttribute('href'))!)
    await topic.click()
    await expect(topicTarget).toBeFocused()
    const group = page.getByRole('region', { name: (await topicTarget.textContent())!, exact: true })
    const back = group.locator('a[href^="#"]').last()
    await expectMinimumHitTarget(back)
    const backTarget = page.locator((await back.getAttribute('href'))!)
    await back.click()
    await expect(backTarget).toBeFocused()
})

test('an unknown address shows the own 404 page of the site, with a way home', async ({ page }) => {
    const response = await page.goto('/no-such-page/')
    expect(response!.status()).toBe(404)
    const main = page.getByRole('main')
    await expect(main.getByRole('heading', { name: 'Page not found', exact: true })).toBeVisible()
    await main.getByRole('link', { name: 'Home', exact: true }).click()
    await expect(page).toHaveURL('/')
    await expect(main.getByRole('heading', { name: 'Selected work', exact: true })).toBeVisible()
})

test('a chosen theme paints the page and survives a reload', async ({ page }) => {
    await page.goto('/')
    const body = page.locator('body')
    const scheme = page.locator('meta[name="color-scheme"]')
    const main = page.getByRole('main')
    const heading = page.getByRole('banner').getByRole('heading', { level: 1 })
    const radix = page.locator('.radix-themes[data-is-root-theme="true"]')
    await expect(body).toHaveAttribute('data-theme', 'dark')
    await expect(themeButton(page)).toHaveAttribute('aria-label', 'Switch to light mode')
    await expect(scheme).toHaveAttribute('content', 'dark')
    await expect.poll(() => paintedBackground(main)).toBe(await cssColor(page, themes.dark.backgroundColor))

    await changeTheme(page)
    const lightBackground = await cssColor(page, themes.default.backgroundColor)
    const lightHeading = await cssColor(page, themes.default.header)
    const lightRadixText = await radix.evaluate(element => getComputedStyle(element).color)
    await expect(scheme).toHaveAttribute('content', 'light')
    await expect.poll(() => paintedBackground(main)).toBe(lightBackground)

    // Keep the app scripts pending to inspect the saved palette before hydration.
    let releaseScripts!: () => void
    const scriptsReady = new Promise<void>(resolve => { releaseScripts = resolve })
    await page.route('**/_next/**/*.js', async route => {
        await scriptsReady
        await route.continue()
    })
    try {
        await page.reload({ waitUntil: 'commit' })
        await expect(body).toHaveAttribute('data-theme', 'light')
        await expect(scheme).toHaveAttribute('content', 'light')
        await expect(page.locator('html')).toHaveCSS('color-scheme', 'light')
        await expect.poll(() => paintedBackground(main)).toBe(lightBackground)
        await expect(heading).toHaveCSS('color', lightHeading)
        await expect(radix).toHaveCSS('color', lightRadixText)
    } finally {
        releaseScripts()
    }
    await expect(themeButton(page)).toHaveAttribute('aria-label', 'Switch to dark mode')
})

test('with reduced motion, the pointer moves neither a card nor its shadow', async ({ page }) => {
    await page.goto(workRoute)
    const controls = [page.getByRole('main').getByRole('region').first().getByRole('link').first(), themeButton(page)]
    const place = (element: Element) => [getComputedStyle(element).transform, getComputedStyle(element, '::after').translate]
    // The first setting proves that the check sees a move.
    for (const reducedMotion of ['no-preference', 'reduce'] as const) {
        await page.emulateMedia({ reducedMotion })
        for (const control of controls) {
            await page.mouse.move(0, 0)
            const atRest = await control.evaluate(place)
            await control.hover()
            if (reducedMotion === 'reduce') expect(await control.evaluate(place)).toEqual(atRest)
            else await expect.poll(async () => (await control.evaluate(place)).filter((value, index) => value !== atRest[index])).toHaveLength(atRest.length)
        }
    }
})

test('the cube in the header starts with all eight corners on the screen', async ({ page }) => {
    await page.goto('/')
    const corners = page.getByRole('banner').locator('[data-vertex-id]')
    await expect(corners).toHaveCount(8)
    for (const corner of await corners.all()) await expect(corner).toBeInViewport({ ratio: 1 })
})

for (const { file, slug, section } of projects) {
    const { data, content } = matter(fs.readFileSync(file, 'utf8'))
    test(`${slug}: exported article matches current source and remains usable in both themes`, async ({ page }) => {
        await page.goto(buildItemPath(section, slug))
        const article = page.getByRole('article')
        await expect(article.getByRole('heading', { name: data.title, exact: true })).toBeVisible()
        await expect(article).toContainText(data.details)
        const headingText = Array.from(content.matchAll(/^### (.+)$|<h3[^>]*>([^<]+)<\/h3>/gm), match => match[1] ?? match[2])
        for (const name of headingText) await expect(article.getByRole('heading', { name, exact: true })).toBeAttached()
        const sectionHeading = article.getByRole('heading', { level: 3 }).first()
        const type = await sectionHeading.evaluate(element => ({
            size: Number.parseFloat(getComputedStyle(element).fontSize),
            line: Number.parseFloat(getComputedStyle(element).lineHeight),
            root: Number.parseFloat(getComputedStyle(document.documentElement).fontSize),
        }))
        expect(type.size).toBeCloseTo(Number.parseFloat(typography['type-h3']) * type.root)
        expect(type.line / type.size).toBeCloseTo(Number.parseFloat(typography['type-lh-h3']))
        for (const image of await article.locator('img:visible').all()) {
            await image.scrollIntoViewIfNeeded()
            await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true)
        }
        for (const palette of orderedThemes) {
            const menu = page.getByRole('navigation', { name: section, exact: true, includeHidden: true })
            if (page.viewportSize()!.width > tokenPixels(breakpoints.tabletMax)) {
                await expect(menu).toBeVisible()
                const current = menu.getByRole('link', { name: data.title, exact: true })
                await expect(current).toHaveAttribute('aria-current', 'page')
                await expect.poll(() => paintedBackground(current)).toBe(await cssColor(page, palette.surface))
            } else {
                await expect(menu).toBeHidden()
            }
            await expect.poll(() => paintedBackground(article)).toBe(await cssColor(page, palette.backgroundColor))
            for (const link of await article.getByRole('link').all()) {
                // Wait for the existing color transition to reach the selected theme.
                await expect(link).toHaveCSS('color', await cssColor(page, palette.link))
                const color = await link.evaluate(element => getComputedStyle(element).color)
                expect(contrastRatio(color, await paintedBackground(link)), (await link.textContent()) ?? '').toBeGreaterThanOrEqual(wcag.textContrast)
                const clipped = await link.evaluate(element => Array.from(element.getClientRects()).some(box => box.left < 0 || box.right > document.documentElement.clientWidth))
                expect(clipped, `link clipped by the viewport: ${await link.textContent()}`).toBe(false)
            }
            await auditBrowser(page)
            await changeTheme(page)
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
    })
}

test('Back and reload keep the position in the research list', async ({ page }) => {
    await page.goto('/research/')
    await page.evaluate(() => document.fonts.ready)
    const main = page.getByRole('main')
    const listHeading = main.getByRole('heading', { name: 'Research', level: 2, exact: true })
    const card = main.locator('a:has(article)').last()
    const title = await card.getByRole('heading').innerText()
    const position = await card.evaluate(element => {
        element.scrollIntoView({ block: 'center' })
        return window.scrollY
    })
    expect(position).toBeGreaterThan(100)
    const expectPosition = async (y: number) => {
        await expect(listHeading).toBeVisible()
        await expect.poll(() => page.evaluate(oldY => Math.abs(window.scrollY - oldY), y)).toBeLessThanOrEqual(100)
        expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
    }

    await card.click()
    await expect(main.getByRole('heading', { name: title, level: 2, exact: true })).toBeVisible()
    await page.goBack()
    await expectPosition(position)

    const beforeReload = await page.evaluate(() => window.scrollY)
    await page.reload()
    await expectPosition(beforeReload)
})

for (const size of [100, 200]) {
    test(`all skip links fit at 320 px with text at ${size} %`, async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 800 })
        await page.goto('/')
        if (size === 200) await page.addStyleTag({ content: 'html { font-size: 200%; }' })
        const links = page.locator('.skip-link')
        await expect(links).toHaveCount(3)
        for (const link of await links.all()) {
            await page.keyboard.press('Tab')
            await expect(link).toBeFocused()
        }
        for (const link of await links.all()) await expect(link).toBeInViewport({ ratio: 1 })
    })
}

test('home cards put pictures above the text on phones and beside it on wider screens', async ({ page }) => {
    await page.goto('/')
    const cards = page.getByRole('main').locator('a[href^="/projects/"]')
    const pending = cards.locator('span[aria-hidden="true"]:empty')
    await expect(pending).toHaveCount(1)
    const illustrated = cards.filter({ has: page.locator('img') })
    expect(await illustrated.count()).toBeGreaterThan(0)
    for (const width of [390, 640, 641, 1280]) {
        await page.setViewportSize({ width, height: 800 })
        if (width <= 640) await expect(pending).toBeHidden()
        else await expect(pending).toHaveCSS('width', '120px')
        for (const card of await illustrated.all()) {
            const picture = card.locator('img')
            await expect(picture).toBeVisible()
            const image = (await picture.boundingBox())!
            const title = (await card.getByRole('heading').boundingBox())!
            if (width <= 640) {
                const inside = await card.evaluate(element => element.clientWidth)
                expect(Math.abs(image.width - inside)).toBeLessThanOrEqual(1)
                expect(Math.abs(image.height - image.width * 9 / 16)).toBeLessThanOrEqual(1)
                expect(title.y).toBeGreaterThanOrEqual(image.y + image.height)
            } else {
                expect(image.width).toBe(120)
                expect(title.x).toBeGreaterThanOrEqual(image.x + image.width)
                expect(title.y).toBeLessThan(image.y + image.height)
            }
        }
    }
})

test('the theme button keeps all four colours in forced colours mode', async ({ page }) => {
    await page.goto('/')
    const squares = themeButton(page).locator('span > span')
    await expect(squares).toHaveCount(4)
    const colours = () => squares.evaluateAll(items => items.map(item => getComputedStyle(item).backgroundColor))
    const original = await colours()
    expect(new Set(original).size).toBe(4)
    await page.emulateMedia({ forcedColors: 'active' })
    await expect.poll(colours).toEqual(original)
})

test('previous and next titles fit in cards of equal height on phones', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await page.goto('/research/agent-memory/')
    await page.evaluate(() => document.fonts.ready)
    const boxes = page.getByRole('navigation', { name: 'Previous and next' }).locator('a > div')
    await expect(boxes).toHaveCount(2)
    for (const box of await boxes.all()) {
        const title = box.locator('span:last-child')
        await expect(title).toBeVisible()
        await expect(title).not.toHaveCSS('text-overflow', 'ellipsis')
        expect(await title.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
    }
    const heights = await boxes.evaluateAll(items => items.map(item => item.getBoundingClientRect().height))
    expect(Math.abs(heights[0] - heights[1])).toBeLessThanOrEqual(1)
})

test('the side menu uses link colour only for other titles and omits underlines', async ({ page }) => {
    await page.setViewportSize({ width: tokenPixels(breakpoints.tabletMax) + 320, height: 800 })
    await page.goto('/research/agent-memory/')
    const menu = page.getByRole('navigation', { name: 'research', exact: true })
    await expect(menu).toBeVisible()
    const text = await cssColor(page, themes.dark.text)
    const link = await cssColor(page, themes.dark.link)
    for (const item of await menu.getByRole('link').all()) {
        await expect(item).toHaveCSS('text-decoration-line', 'none')
    }
    await expect(menu.locator('a[aria-current="page"] p:first-child')).toHaveCSS('color', text)
    const other = menu.locator('a:not([aria-current])').first()
    await expect(other.locator('p:first-child')).toHaveCSS('color', link)
    await expect(other.locator('p:last-child')).toHaveCSS('color', text)
})
