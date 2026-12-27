import fs from 'node:fs'
import matter from 'gray-matter'
import { expect, test } from '@playwright/test'
import { buildItemPath } from '../../lib/routes'
import { articles } from '../support/content'
import { changeTheme, expectCodeContrast } from '../support/browser'
import { spacing, tokenPixels } from '../support/designTokens'

for (const { section, slug, file } of articles) {
    const { content, data } = matter(fs.readFileSync(file, 'utf8'))
    const sides = content.match(/<Side>/g)?.length ?? 0
    const drawings = content.match(/<Drawing\b/g)?.length ?? 0

    for (const width of [390, 1024, 1492, 1920]) {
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
                const text = row.locator(':scope > :first-child:not([data-article-side])')
                const side = row.locator(':scope > [data-article-side]')
                const prose = (await text.boundingBox())!
                const box = (await side.boundingBox())!
                if (width === 390) {
                    expect(prose.y + prose.height).toBeLessThanOrEqual(box.y)
                    for (const cell of [prose, box]) expect(Math.abs(cell.width - canvas.width)).toBeLessThanOrEqual(1)
                } else {
                    edge ??= box.x
                    expect(Math.abs(box.x - edge)).toBeLessThanOrEqual(1)
                    if (width >= 1492) expect(box.x).toBeGreaterThan(prose.x + prose.width)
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
                    expect((await visible.boundingBox())!.height).toBeLessThanOrEqual(page.viewportSize()!.height)
                }
            }
        })
    }
}
