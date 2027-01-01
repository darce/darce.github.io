import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import ImageViewer from '../../components/common/ImageViewer/ImageViewer'
import { getImageEntry } from '../../lib/imageManifest'

it('limits raster images to manifest dimensions and lets drawings fill the viewer', () => {
    // jsdom has no native dialog methods.
    HTMLDialogElement.prototype.showModal = function () { this.open = true }
    HTMLDialogElement.prototype.close = function () { this.open = false }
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
