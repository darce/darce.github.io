import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import ImageViewer from '../../components/common/ImageViewer/ImageViewer'
import { Drawing } from '../../components/features/ProjectDetails/ArticleLayout'
import { THEME_STORAGE_KEY, ThemeProvider } from '../../contexts/ThemeContext'
import { getImageEntry } from '../../lib/imageManifest'

beforeEach(() => {
    // jsdom has no native dialog methods.
    HTMLDialogElement.prototype.showModal = function () { this.open = true }
    HTMLDialogElement.prototype.close = function () { this.open = false }
})

it('updates the open drawing when another tab changes the theme', () => {
    const previous = localStorage.getItem(THEME_STORAGE_KEY)
    try {
        localStorage.setItem(THEME_STORAGE_KEY, 'light')
        render(<ThemeProvider><Drawing name="angle" height={244} alt="Angle" /></ThemeProvider>)
        fireEvent.click(screen.getByRole('button', { name: 'Expand image: Angle' }))
        const image = within(screen.getByRole('dialog')).getByRole('img')
        expect(image).toHaveAttribute('src', '/images/research/angle.svg')
        localStorage.setItem(THEME_STORAGE_KEY, 'dark')
        fireEvent(window, new StorageEvent('storage', { key: THEME_STORAGE_KEY, storageArea: localStorage }))
        expect(image).toHaveAttribute('src', '/images/research/angle-dark.svg')
    } finally {
        if (previous === null) localStorage.removeItem(THEME_STORAGE_KEY)
        else localStorage.setItem(THEME_STORAGE_KEY, previous)
    }
})

it('limits raster images to manifest dimensions and lets drawings fill the viewer', () => {
    const src = 'research/dec-29-1977-on-kawara.jpg'
    const native = getImageEntry(src)!
    const props = { alt: 'Example', width: 336, height: 120, onClose: vi.fn() }
    const { rerender } = render(<ImageViewer src={src} {...props} />)
    expect(screen.getByRole('dialog', { name: props.alt })).toBeVisible()
    expect(screen.queryByRole('heading')).toBeNull()
    expect(screen.getByRole('img')).toHaveStyle({ maxWidth: `${native.width}px`, maxHeight: `${native.height}px` })
    rerender(<ImageViewer src="research/rotation-directions.svg" {...props} />)
    expect(screen.getByRole('img').style.maxWidth).toBe('')
    expect(screen.getByRole('img').style.maxHeight).toBe('')
})
