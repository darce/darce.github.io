import React, { useState } from 'react'
import ResponsiveImage from '../../common/ResponsiveImage/ResponsiveImage'
import ImageViewer from '../../common/ImageViewer/ImageViewer'
import { getImageEntry } from '../../../lib/imageManifest'
import styles from './ArticleLayout.module.scss'

interface ArticleFigureProps {
    /** Local image path under /images. */
    src: string
    alt: string
    caption?: string
    width?: number
    height?: number
    onError?: () => void
    children?: React.ReactNode
}

/** The styles limit a picture to its own width, and a portrait one beside text to a height. */
export function figureSize(src: string, width?: number, height?: number) {
    const native = getImageEntry(src) ?? { width, height }
    if (!native.width) return {}
    return {
        'data-portrait': native.height ? native.height > native.width : undefined,
        style: {
            '--figure-native-width': `${native.width}px`,
            ...(native.height && { '--figure-ratio': native.width / native.height }),
        } as React.CSSProperties,
    }
}

const ArticleFigure: React.FC<ArticleFigureProps> = ({
    src, alt, caption, width, height, onError, children,
}) => {
    const [viewing, setViewing] = useState(false)
    const size = figureSize(src, width, height)
    const image = <ResponsiveImage
        src={src}
        alt={alt}
        width={width}
        height={height}
        sizes="auto, 100vw"
        onError={onError}
    />
    const figure = <figure className={styles.figure} {...size}>
        <button type="button" className={styles.imageTrigger} aria-label={`Expand image: ${alt}`} aria-haspopup="dialog" onClick={() => setViewing(true)}>
            {image}
        </button>
        {caption && <figcaption>{caption}</figcaption>}
    </figure>

    return <>
        {figure}
        {children}
        {viewing && <ImageViewer src={src} alt={alt} width={width} height={height} onClose={() => setViewing(false)} />}
    </>
}

export default ArticleFigure
