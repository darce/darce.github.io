import { expect, type Locator } from '@playwright/test'
import { contrastRatio, paintedBackground, test, wcag } from '../support/browser'

const route = '/research/rotation-matrices/'
const transforms = (corners: Locator) => corners.evaluateAll(elements =>
    elements.map(element => (element as HTMLElement).style.transform))

test('each cube corner stays visible in forced colours', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' })
    await page.goto(route)
    for (const region of [page.getByRole('banner'), page.getByRole('article')]) {
        const corners = region.locator('[data-vertex-id]')
        await expect(corners).toHaveCount(8)
        for (const corner of await corners.all()) {
            const ground = await paintedBackground(corner.locator('..'))
            const color = await corner.evaluate(element => getComputedStyle(element).backgroundColor)
            expect(contrastRatio(color, ground)).toBeGreaterThanOrEqual(wcag.graphicContrast)
            await expect(corner).toHaveCSS('mix-blend-mode', 'normal')
        }
    }
})

test('ArrowDown turns only the article cube on a desktop', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop')
    await page.goto(route)
    await page.evaluate(() => document.fonts.ready)
    const article = page.getByRole('article')
    const corners = article.locator('[data-vertex-id]')
    const header = page.getByRole('banner').locator('[data-vertex-id]')
    await expect(corners).toHaveCount(8)
    await expect(header).toHaveCount(8)
    await article.getByRole('link', { name: 'Modern Robotics on rotation matrices' }).focus()
    await expect(corners.locator('..').first()).toBeInViewport()
    const before = await transforms(corners)
    const decoration = await transforms(header)
    await page.keyboard.press('ArrowDown')
    await expect.poll(() => transforms(corners)).not.toEqual(before)
    expect(await transforms(header)).toEqual(decoration)
})
