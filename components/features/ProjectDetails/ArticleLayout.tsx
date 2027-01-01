import React, { Children, isValidElement, useState } from 'react'
import { useTheme } from '../../../contexts/ThemeContext'
import ImageViewer from '../../common/ImageViewer/ImageViewer'
import styles from './ArticleLayout.module.scss'

type Content = { children: React.ReactNode }

export const Side = ({ children }: Content) => (
    <div className={styles.side} data-article-side>{children}</div>
)

export function Row({ children }: Content) {
    const heading: React.ReactNode[] = []
    const text: React.ReactNode[] = []
    const side: React.ReactNode[] = []
    Children.toArray(children).forEach(child => {
        if (typeof child === 'string' && !child.trim()) return
        if (isValidElement(child) && child.type === Side) side.push(child)
        else if (!text.length && isValidElement<{ children?: React.ReactNode }>(child) && (
            child.type === 'h2' || child.type === 'h3' || child.type === 'h4' ||
            (heading.length && child.type === 'span' && !Children.count(child.props.children))
        )) heading.push(child)
        else text.push(child)
    })
    return (
        <div className={styles.row} data-article-row>
            {heading.length > 0 && <div className={styles.heading}>{heading}</div>}
            <div className={styles.text}>{text}</div>
            {side}
        </div>
    )
}

export const Band = ({ children }: Content) => (
    <div className={styles.band}>{children}</div>
)

export const MoreCode = ({ label, children }: Content & { label: string }) => (
    <details className={styles.more}>
        <summary>{label}</summary>
        {children}
    </details>
)

interface DrawingProps {
    name: string
    folder?: 'research' | 'projects'
    height: number
    /** Blank units above a label at the top, so that its ink meets the first line of the text. */
    labelTop?: number
    alt: string
    caption?: string
}

export function Drawing({ name, folder = 'research', height, labelTop, alt, caption }: DrawingProps) {
    const [viewing, setViewing] = useState(false)
    const { appearance } = useTheme()
    const base = `${folder}/${name}`
    const src = appearance === 'dark' ? `${base}-dark.svg` : `${base}.svg`
    const size = { width: 336, height }
    return (
        <figure className={styles.drawing} data-square-or-wider={height <= size.width}
            style={labelTop ? { '--label-top': labelTop } as React.CSSProperties : undefined}>
            <button type="button" className={styles.imageTrigger} aria-label={`Expand image: ${alt}`} aria-haspopup="dialog"
                onClick={() => setViewing(true)}>
                <img className={styles.light} src={`/images/${base}.svg`} alt={alt} {...size} />
                <img className={styles.dark} src={`/images/${base}-dark.svg`} alt={alt} loading="lazy" {...size} />
            </button>
            {caption && <figcaption>{caption}</figcaption>}
            {viewing && <ImageViewer src={src} alt={alt} {...size} onClose={() => setViewing(false)} />}
        </figure>
    )
}

// KaTeX emits this wrapper for display math. Leave other MDX divs alone.
export const ArticleDiv = (props: React.ComponentPropsWithoutRef<'div'>) =>
    props.className?.split(' ').includes('math-display')
        ? <div {...props} tabIndex={0} />
        : <div {...props} />
