import fs from 'node:fs'
import matter from 'gray-matter'
import { expect, test } from '@playwright/test'
import { buildItemPath, resolveNavPath } from '../../lib/routes'
import { articles } from '../support/content'
import { breakpoints, palettes, spacing, themes, tokenPixels, typography } from '../support/designTokens'
import { auditBrowser, changeTheme, contrastRatio, cssColor, expectMinimumHitTarget, paintedBackground, primaryNavigation, themeButton, wcag } from '../support/browser'

const projects = articles.filter(article => article.section === 'projects')
const workRoute = resolveNavPath(buildItemPath(projects[0].section, projects[0].slug))
const drawings = articles.filter(article => /<AsciiScreen\b/.test(fs.readFileSync(article.file, 'utf8')))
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
        for (const image of await article.locator('img').all()) {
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

for (const { section, slug, file } of drawings) {
    const source = fs.readFileSync(file, 'utf8')
    const authoredDrawings = [...source.matchAll(/<AsciiScreen\b[^>]*>/g)]
    const alternatives = authoredDrawings.map(([tag]) => tag.match(/\blabel="([^"]*)"/)?.[1])
    test(`${slug}: ASCII drawings retain their accessible alternative and do not wrap`, async ({ page }) => {
        await page.goto(buildItemPath(section, slug))
        // SVG workflows share the image role; only ASCII figures contain preformatted text.
        const article = page.getByRole('article')
        const drawings = article.locator('figure[role="img"]').filter({ has: page.locator('pre') })
        expect(authoredDrawings.length).toBeGreaterThan(0)
        await expect(drawings).toHaveCount(authoredDrawings.length)
        expect(await drawings.count()).toBeGreaterThan(0)
        for (const palette of orderedThemes) {
            await expect.poll(() => paintedBackground(article)).toBe(await cssColor(page, palette.backgroundColor))
            for (const [index, figure] of (await drawings.all()).entries()) {
                expect(alternatives[index]).toMatch(/\S/)
                await expect(figure).toHaveAccessibleName(alternatives[index]!)
                await expect(figure).toHaveAccessibleName(/\S/)
                const pre = figure.locator('pre')
                await expect(pre).toHaveCSS('white-space', 'pre')
                const foreground = await pre.evaluate(element => getComputedStyle(element).color)
                expect(foreground).toBe(await cssColor(page, palettes.ink))
                expect(contrastRatio(foreground, await paintedBackground(pre))).toBeGreaterThanOrEqual(wcag.textContrast)
            }
            await changeTheme(page)
        }
    })
}
