import React, { useCallback, useState } from 'react'
import dynamic from 'next/dynamic'
import { MarkdownData } from '../../../types'
import { MDXRemote } from 'next-mdx-remote'
import ResponsiveImage from '../../common/ResponsiveImage/ResponsiveImage'
import ArticleFigure from './ArticleFigure'
import ArticleVideo from './ArticleVideo'
import SearchWorkflow from './SearchWorkflow'
import ArticleCode, { CodeIsIllustration } from './ArticleCode'
import { OrderBookProvider } from '../OrderBook/OrderBookProvider'
import Cube from '../../common/Cube/Cube'

import 'highlight.js/styles/github.css'
// A dynamic import would bring these styles after an article that opens by a link.
import 'katex/dist/katex.min.css'

import cubeStyles from '../../common/Cube/Cube.module.scss'
import { formatResearchMeta } from '../../../lib/researchEvidenceLabels'
import styles from './ProjectDetails.module.scss'
import layoutStyles from './ArticleLayout.module.scss'
import { Row, Side, Band, MoreCode, Drawing, ArticleDiv } from './ArticleLayout'

// Dynamic imports for MDX components — render noscript fallback when JS is unavailable
const NoScriptFallback = () => (
    <noscript>
        <p className={styles.noScript}>This interactive component requires JavaScript to run.</p>
    </noscript>
)

const OrderBook = dynamic(() => import('../OrderBook/OrderBook'), { ssr: false, loading: NoScriptFallback })
// The provider's socket starts in an effect. Rendering it on the server keeps
// its article children visible before JavaScript or a network connection.
const BestBid = dynamic(() => import('../OrderBook/OrderBookMetrics').then(mod => mod.BestBid), { ssr: false })
const BestAsk = dynamic(() => import('../OrderBook/OrderBookMetrics').then(mod => mod.BestAsk), { ssr: false })
const Spread = dynamic(() => import('../OrderBook/OrderBookMetrics').then(mod => mod.Spread), { ssr: false })
const OrderImbalance = dynamic(() => import('../OrderBook/OrderBookMetrics').then(mod => mod.OrderImbalance), { ssr: false })

// Wrapped Cube for MDX content with constrained height
const MDXCube = () => (
    <div className={cubeStyles.cubeContainer}>
        <Cube />
    </div>
)

// A drawing up to this width, in px, leaves room for its caption at its side.
const NARROW_DRAWING = 340

// Custom components available in MDX content
const Diagram = ({
    src,
    alt,
    caption,
    layout = 'wide',
    width,
    height,
}: {
    src: string
    alt: string
    caption?: string
    layout?: 'inset' | 'wide'
    width?: number
    height?: number
}) => (
    <ArticleFigure
        src={src.replace(/^\/images\//, '')}
        alt={alt}
        caption={caption}
        layout={layout}
        width={width}
        height={height}
        className={width && width <= NARROW_DRAWING ? `${styles.diagram} ${styles.narrowDiagram}` : styles.diagram}
    />
)

const DiagramPair = ({ children }: { children: React.ReactNode }) => (
    <div className={styles.diagramPair} data-diagram-pair>{children}</div>
)

const PullQuote = ({ children }: { children: React.ReactNode }) => (
    <blockquote className={styles.pullQuote}>{children}</blockquote>
)

// ASCII wireframes read as noise character-by-character; expose them as a
// single labelled image and hide the box-drawing from assistive tech
const AsciiScreen = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <figure role="img" aria-label={label} className={styles.asciiScreen}>
        <CodeIsIllustration.Provider value={true}>
            <div aria-hidden="true">{children}</div>
        </CodeIsIllustration.Provider>
    </figure>
)

const mdxComponents = {
    OrderBook,
    OrderBookProvider,
    BestBid,
    BestAsk,
    Spread,
    OrderImbalance,
    Cube: MDXCube,
    Diagram,
    DiagramPair,
    PullQuote,
    AsciiScreen,
    SearchWorkflow,
    Figure: ArticleFigure,
    Video: ArticleVideo,
    pre: ArticleCode,
    hr: () => null,
}

const columnComponents = {
    ...mdxComponents,
    Row, Side, Band, MoreCode, Drawing,
    div: ArticleDiv,
    Figure: (props: React.ComponentProps<typeof ArticleFigure>) => <ArticleFigure {...props} columnLayout />,
}

interface ProjectDetailsProps {
    project: MarkdownData
    className?: string
}

const ProjectDetails: React.FC<ProjectDetailsProps> = ({ project, className }) => {
    const [failedImages, setFailedImages] = useState<Set<number>>(new Set())

    const handleImageError = useCallback((index: number) => {
        setFailedImages(prev => new Set(prev).add(index))
    }, [])

    if (!project) {
        return null
    }

    const editorialMeta = formatResearchMeta(project.metaData.type, project.metaData.status)
    const { subtitle, details, articleLayout, masthead } = project.metaData
    const columns = articleLayout === 'steps' || articleLayout === 'study'
    const article = columns ? layoutStyles : styles
    const credit = masthead?.caption ?? (columns ? undefined : masthead?.alt)

    return (
        <article className={`${article.projectDetails} ${className || ''} `}>
            <h2>{project.metaData.title}</h2>
            {editorialMeta && <p className={article.editorialMeta}>{columns
                ? editorialMeta.split(' · ').map(label => <span key={label}>{label}</span>)
                : editorialMeta}</p>}
            <div className={article.lede}>
                <div className={article.metadata}>
                    {project.metaData.links && (
                        <div className={article.links}>
                            <a target="_blank" rel="noopener noreferrer" href={project.metaData.links[0].url}>{project.metaData.links[0].label}</a>
                        </div>
                    )}
                    {subtitle && subtitle !== details && <p className={article.deck}>{subtitle}</p>}
                    <p>{details}</p>
                </div>
                {masthead && (
                    <figure className={article.masthead} data-article-masthead>
                        <div className={article.mastheadPlate}>
                            <ResponsiveImage
                                src={masthead.src}
                                alt={masthead.alt}
                                priority
                                sizes={columns ? "100vw" : "(max-width: 1024px) 100vw, 680px"}
                                style={columns ? undefined : { width: 'auto', height: 'auto' }}
                            />
                        </div>
                        {credit && <figcaption>{credit}</figcaption>}
                    </figure>
                )}
            </div>

            <div
                className={`${article.post} ${project.metaData.articleLayout === 'flow' ? styles.flowPost : ''}`}
                data-article-body
                data-article-layout={project.metaData.articleLayout}
            >
                {project.metaData.images &&
                    project.metaData.images.map((image, index) => {
                        if (failedImages.has(index)) return null
                        return (
                            <ArticleFigure
                                key={index}
                                columnLayout={columns}
                                src={image.src}
                                alt={image.alt}
                                caption={image.caption}
                                side={index % 2 === 0 ? 'right' : 'left'}
                                onError={() => handleImageError(index)}
                            />
                        )
                    })}
                <div className={article.source} data-figure-start={(project.metaData.images?.length ?? 0) % 2 === 0 ? 'right' : 'left'}>
                    <MDXRemote {...project.mdxSource} components={columns ? columnComponents : mdxComponents} />
                </div>
            </div>
            {!columns && <hr className={styles.divider} />}
        </article >
    )
}
export default ProjectDetails
