import { ReactElement } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import type { NextPageWithLayout } from './_app'
import { getMdxContent, getMdxIndexContent } from '../lib/getMdxContent'
import { ContentIndexData, MetaImage } from '../types'
import Layout from '../components/layout/Layout'
import ResponsiveImage from '../components/common/ResponsiveImage/ResponsiveImage'
import { SITE_TITLE, SITE_DESCRIPTION, SITE_URL, websiteJsonLd } from '../lib/seo'
import styles from '../styles/landingPage.module.scss'

export const FEATURED_SLUGS = ['photoshelter', 'msnbc', 'visual-search-workbench', 'altcontext']

export const FEATURED_METRICS: Record<string, string> = {
    photoshelter: 'Organizations keep large collections of photographs in PhotoShelter, but its menus did not work properly without a mouse. I led an audit against WCAG 2.1, the international guidelines for accessible web pages, and the repairs that followed. I rebuilt the keyboard navigation and mentored four developers. My prototype of a workflow, built with React, a code library for web pages, helped shape the Smart Galleries feature.',
    msnbc: 'On the video pages of MSNBC, the American news channel, the live program had to keep playing while viewers opened coverage or comments beside it. I proposed and prototyped panels that open and close around the player. I then helped deliver the interface, built with AngularJS, a framework for web apps, with MSNBC’s own team and outside vendors.',
    'visual-search-workbench': 'This Mac app finds photographs by how they look, even when the file name is only a number. You search with words or a photograph, then browse similar photographs on a map, where they sit near each other, and in a grid. I built it with SwiftUI, Apple’s toolkit for app interfaces, and it processes the photographs on the Mac itself.',
    altcontext: 'I am building a tool for WordPress editors that drafts alt text, the description that software reads aloud to people who cannot see a photograph. It suggests names from the publisher’s own roster of people, and the editor checks them. The draft uses those names, the photograph and the page text, and nothing is saved until the editor has reviewed it.',
}

const FEATURED_TITLES: Record<string, string> = {
    photoshelter: 'PhotoShelter',
    msnbc: 'MSNBC',
    'visual-search-workbench': 'Visual Search Workbench',
    altcontext: 'AltContext',
}

const FEATURED_LABELS: Record<string, string> = {
    photoshelter: 'Accessibility and prototyping',
    msnbc: 'Live video and web interface',
    'visual-search-workbench': 'Photograph search for Mac',
    altcontext: 'WordPress tool in development',
}

const isStillImage = (src: string): boolean => !/\.gif$/i.test(src)

const heroPriorityAttributes: Record<string, string> = { fetchpriority: 'high' }

export const cardIconFor = (project: ContentIndexData): MetaImage | undefined => {
    const { masthead, thumbnail, images } = project.metaData
    const candidates = [thumbnail, masthead, ...(images ?? [])].filter(
        (image): image is MetaImage => Boolean(image?.src),
    )
    return candidates.find((image) => isStillImage(image.src)) ?? candidates[0]
}

interface LandingProps {
    featuredProjects: ContentIndexData[]
}

const Landing: NextPageWithLayout<LandingProps> = ({ featuredProjects }) => {
    return (
        <>
            <Head>
                <title>{SITE_TITLE}</title>
                <meta key="description" name="description" content={SITE_DESCRIPTION} />
                <meta key="og:title" property="og:title" content={SITE_TITLE} />
                <meta key="og:description" property="og:description" content={SITE_DESCRIPTION} />
                <meta key="og:url" property="og:url" content={SITE_URL} />
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }}
                />
            </Head>
            <div className="contentCards">
                <section className={styles.hero}>
                    <div className={styles.heroInner}>
                        <figure className={styles.headshot}>
                            <picture>
                                <source
                                    media="(max-width: 768px)"
                                    srcSet="/images/headshot-dithered-atkinson-96.png"
                                    width={96}
                                    height={96}
                                />
                                <img
                                    src="/images/headshot-dithered-atkinson-120.png"
                                    alt="Daniel Arcé, portrait by Liam Maloney"
                                    width={120}
                                    height={120}
                                    decoding="async"
                                    {...heroPriorityAttributes}
                                />
                            </picture>
                        </figure>
                        <div className={styles.heroText}>
                            <p className={styles.positioning}>
                                I build websites and desktop software for newsrooms and archives, often around
                                photographs. I use working prototypes, because people can try an idea and find out
                                where an interface gets in their way. Before I worked independently, I spent years at
                                PhotoShelter, where organizations store their photographs, and at the news channel
                                MSNBC. At PhotoShelter, I rebuilt the keyboard navigation so that people could use the
                                menus without a mouse. At MSNBC, I helped build a page on which live video kept
                                playing while viewers looked for another story.
                            </p>
                            <a className={styles.cta} href="mailto:daniel.arce@gmail.com">
                                <span className={styles.ctaInner}>Get in touch</span>
                            </a>
                        </div>
                    </div>
                </section>

                <section className={styles.featured}>
                    <h2>Selected work</h2>
                    <ul className={styles.projectList}>
                        {featuredProjects.map((project, index) => {
                            const icon = cardIconFor(project)
                            return (
                                <li key={project.slug} className={styles.projectItem}>
                                    <Link href={`/projects/${project.slug}/`} className={styles.projectLink}>
                                        <div className={styles.projectItemInner}>
                                            <div className={styles.projectHead}>
                                                <span
                                                    className={icon ? styles.projectIcon : `${styles.projectIcon} ${styles.projectIconPending}`}
                                                    aria-hidden="true"
                                                >
                                                    {icon && (
                                                        <ResponsiveImage
                                                            src={icon.src}
                                                            alt=""
                                                            sizes="120px"
                                                            priority={index < 2}
                                                            style={{
                                                                width: '100%',
                                                                height: '100%',
                                                                objectFit: 'cover',
                                                                ...(icon.position ? { objectPosition: icon.position } : {}),
                                                            }}
                                                        />
                                                    )}
                                                </span>
                                                <div className={styles.projectText}>
                                                    <h3 className={styles.projectTitle}>
                                                        {FEATURED_TITLES[project.slug] ?? project.metaData.title}
                                                    </h3>
                                                    <p className={styles.projectMeta}>
                                                        {FEATURED_LABELS[project.slug] ?? project.metaData.subtitle}
                                                    </p>
                                                    <p className={styles.projectDesc}>{FEATURED_METRICS[project.slug]}</p>
                                                </div>
                                            </div>
                                        </div>
                                    </Link>
                                </li>
                            )
                        })}
                    </ul>
                    <Link href="/work/" className={styles.viewAll}>View all projects &rarr;</Link>
                </section>
            </div>
        </>
    )
}

Landing.getLayout = (page: ReactElement) => <Layout>{page}</Layout>

export const getStaticProps = async () => {
    const projectsProps = await getMdxIndexContent({ subDir: 'projects' })
    const headerProps = await getMdxIndexContent({ subDir: 'header' })
    const footerProps = await getMdxContent({ subDir: 'footer' })
    const featuredProjects = FEATURED_SLUGS
        .map(slug => projectsProps.parsedMdxArray.find(p => p.slug === slug))
        .filter((p): p is ContentIndexData => p !== undefined)
    return {
        props: {
            featuredProjects,
            headerData: headerProps.parsedMdxArray,
            footerData: footerProps.parsedMdxArray,
        },
    }
}

export default Landing
