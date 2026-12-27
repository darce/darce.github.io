import type { ReactElement } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import type { NextPageWithLayout } from './_app'
import Layout from '../components/layout/Layout'
import { getMdxContent, getMdxIndexContent } from '../lib/getMdxContent'
import { SITE_NAME } from '../lib/seo'
import styles from '../styles/notFound.module.scss'

const NotFoundPage: NextPageWithLayout = () => {
    return (
        <div className="contentCards">
            <Head>
                <title>404 — {SITE_NAME}</title>
                <meta name="robots" content="noindex" />
            </Head>
            <h2>Page not found</h2>
            <p>The address may be old or have a typing error, but these pages exist:</p>
            <ul className={styles.links}>
                <li><Link href="/">Home</Link></li>
                <li><Link href="/work/">Work</Link></li>
                <li><Link href="/research/">Research</Link></li>
                <li><Link href="/about/">About</Link></li>
            </ul>
        </div>
    )
}

NotFoundPage.getLayout = (page: ReactElement) => {
    return (
        <Layout>
            {page}
        </Layout>
    )
}

export const getStaticProps = async () => {
    const headerProps = await getMdxIndexContent({ subDir: 'header' })
    const footerProps = await getMdxContent({ subDir: 'footer' })
    return {
        props: {
            headerData: headerProps.parsedMdxArray,
            footerData: footerProps.parsedMdxArray,
        },
    }
}

export default NotFoundPage
