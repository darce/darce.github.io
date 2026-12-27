import React, { useCallback, useState } from 'react'
import dynamic from 'next/dynamic'
import { MarkdownData } from '../../../types'
import { MDXRemote } from 'next-mdx-remote'
import ResponsiveImage from '../../common/ResponsiveImage/ResponsiveImage'
import ArticleFigure, { figureSize } from './ArticleFigure'
import ArticleVideo from './ArticleVideo'
import ArticleCode from './ArticleCode'
import { OrderBookProvider } from '../OrderBook/OrderBookProvider'
import Cube from '../../common/Cube/Cube'

// A dynamic import would bring these styles after an article that opens by a link.
import 'katex/dist/katex.min.css'

import cubeStyles from '../../common/Cube/Cube.module.scss'
import { formatResearchMeta } from '../../../lib/researchEvidenceLabels'
import article from './ArticleLayout.module.scss'
import { Row, Side, Band, MoreCode, Drawing, ArticleDiv } from './ArticleLayout'

// Dynamic imports for MDX components — render noscript fallback when JS is unavailable
const NoScriptFallback = () => (
    <noscript>
        <p className={article.noScript}>This interactive component requires JavaScript to run.</p>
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

const MDXOrderBook = () => (
    <div className={article.orderBook}>
        <OrderBook />
    </div>
)

const mdxComponents = {
    OrderBook: MDXOrderBook,
    OrderBookProvider,
    BestBid,
    BestAsk,
    Spread,
    OrderImbalance,
    Cube: MDXCube,
    Figure: ArticleFigure,
    Video: ArticleVideo,
    pre: ArticleCode,
    hr: () => null,
    Row, Side, Band, MoreCode, Drawing,
    div: ArticleDiv,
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

    return (
        <article className={`${article.projectDetails} ${className || ''}`}>
            <h2>{project.metaData.title}</h2>
            {editorialMeta && <p className={article.editorialMeta}>{editorialMeta}</p>}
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
                    <figure className={article.masthead} data-article-masthead {...figureSize(masthead.src)}>
                        <ResponsiveImage
                            src={masthead.src}
                            alt={masthead.alt}
                            priority
                            sizes="100vw"
                        />
                        {masthead.caption && <figcaption>{masthead.caption}</figcaption>}
                    </figure>
                )}
            </div>

            <div
                className={article.post}
                data-article-body
                data-article-layout={articleLayout}
            >
                {project.metaData.images &&
                    project.metaData.images.map((image, index) => {
                        if (failedImages.has(index)) return null
                        return (
                            <ArticleFigure
                                key={index}
                                src={image.src}
                                alt={image.alt}
                                caption={image.caption}
                                onError={() => handleImageError(index)}
                            />
                        )
                    })}
                <div className={article.source}>
                    <MDXRemote {...project.mdxSource} components={mdxComponents} />
                </div>
            </div>
        </article>
    )
}
export default ProjectDetails
