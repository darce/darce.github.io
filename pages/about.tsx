import type { ReactElement, ReactNode } from 'react'
import { useMemo } from 'react'
import Head from 'next/head'
import type { NextPageWithLayout } from './_app'
import { MarkdownData, MetaImage } from '../types'
import { getMdxContent, getMdxIndexContent } from '../lib/getMdxContent'
import { MDXRemote } from 'next-mdx-remote'
import Layout from '../components/layout/Layout'
import styles from '../styles/aboutPage.module.scss'
import { SITE_URL, SITE_NAME, personJsonLd } from '../lib/seo'

interface AboutPageProps {
    aboutData: MarkdownData[]
}

const aboutPersonJsonLd = {
    ...personJsonLd,
    sameAs: personJsonLd.sameAs.filter(profile =>
        profile.startsWith('https://github.com/') || profile.startsWith('https://www.linkedin.com/'),
    ),
}

const Headshot = ({ image }: { image: MetaImage }) => (
    <figure className={styles.headshot}>
        <picture>
            <source
                media="(max-width: 768px)"
                srcSet="/images/headshot-dithered-atkinson-120.png"
                width={120}
                height={120}
            />
            <img
                src={`/images/${image.src}`}
                alt={image.alt}
                width={200}
                height={200}
            />
        </picture>
    </figure>
)

const AboutPage: NextPageWithLayout<AboutPageProps> = ({ aboutData }) => {
    const pageTitle = `About ${SITE_NAME}`
    const aboutContent = aboutData[0]
    const headShotObj = aboutContent.metaData.images ? aboutContent.metaData.images[0] : null

    const aboutPageDescription = 'Daniel Arcé builds websites and desktop software for newsrooms, photographers and archives. He is based in Toronto and regularly works with teams in New York.'

    const mdxComponents = useMemo(() => ({
        Intro: ({ children }: { children?: ReactNode }) => (
            <section className={styles.intro}>
                {headShotObj && <Headshot image={headShotObj} />}
                <div className={styles.introText}>{children}</div>
            </section>
        ),
    }), [headShotObj])

    return (
        <div className={`aboutPage ${styles.about}`}>
            <Head>
                <title>{pageTitle}</title>
                <meta key="description" name="description" content={aboutPageDescription} />
                <meta key="og:title" property="og:title" content={pageTitle} />
                <meta key="og:description" property="og:description" content={aboutPageDescription} />
                <meta key="og:url" property="og:url" content={`${SITE_URL}/about/`} />
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: JSON.stringify(aboutPersonJsonLd) }}
                />
            </Head>
            <article className={styles.source}>
                <MDXRemote {...aboutContent.mdxSource} components={mdxComponents} />
            </article>
        </div>
    )
}

AboutPage.getLayout = (page: ReactElement) => {
    return (
        <Layout>
            {page}
        </Layout>
    )
}

/** Call getStaticProps on build */
export const getStaticProps = async () => {
    const aboutProps = await getMdxContent({ subDir: 'about' })
    const headerProps = await getMdxIndexContent({ subDir: 'header' })
    const footerProps = await getMdxContent({ subDir: 'footer' })

    return {
        props: {
            aboutData: aboutProps.parsedMdxArray,
            headerData: headerProps.parsedMdxArray,
            footerData: footerProps.parsedMdxArray,
        }
    }
}
export default AboutPage
