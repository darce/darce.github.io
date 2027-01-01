import type { ReactElement } from 'react'
import Head from 'next/head'
import type { NextPageWithLayout } from './_app'
import Layout from '../components/layout/Layout'
import { getMdxContent, getMdxIndexContent } from '../lib/getMdxContent'
import { SITE_URL } from '../lib/seo'

const PrivacyPage: NextPageWithLayout = () => {
    const pageTitle = 'Privacy policy of darce.xyz'
    const description = 'This policy says which data about your visit darce.xyz sends to two services that measure visits, and how you can turn both of them off.'

    return (
        <div className="singleColumn">
            <Head>
                <title>{pageTitle}</title>
                <meta key="description" name="description" content={description} />
                <meta key="og:title" property="og:title" content={pageTitle} />
                <meta key="og:description" property="og:description" content={description} />
                <meta key="og:url" property="og:url" content={`${SITE_URL}/privacy/`} />
            </Head>

            <h2>Privacy</h2>

            <p>
                This site sends usage events to two services, to understand which pages visitors
                use and how those pages perform. A usage event is a short message that your
                browser sends about what happens on a page. The services are Google Analytics, a
                Google service that measures visits, and AltContext analytics, a service that the
                site owner operates.
            </p>

            <h3>What is collected</h3>
            <ul>
                <li>Page views (which pages are visited)</li>
                <li>Engagement time (how long pages are viewed)</li>
                <li>Scroll depth (how far down a page visitors scroll)</li>
                <li>Web performance metrics (measurements of page load speed)</li>
                <li>Referrer URL (the web address of the page that had the link to this site, which shows how visitors arrived)</li>
                <li>UTM campaign parameters, if present in the URL (labels that the author of a link can add to its web address, for example the name of a newsletter)</li>
            </ul>

            <h3>How it is collected</h3>
            <p>
                AltContext analytics runs at marketing.altcontext.com. It is separate from the
                AltContext product, which describes images. AltContext analytics stores a randomly
                generated identifier in localStorage, a small store in your browser where a site
                can keep data. It includes this identifier with the usage events, so visits from
                that browser can be linked to each other. The analytics code does not ask for your
                name or email address.
            </p>

            <h3>Third parties</h3>
            <p>
                Google Analytics is subject to{' '}
                <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">
                    Google&rsquo;s Privacy Policy
                </a>.
                {' '}On public visits, Google Analytics may set cookies, which are small pieces of
                text that a site stores in your browser. This page describes the events sent by
                the browser. Server retention and network logs have not been verified for this
                policy.
            </p>

            <h3>Your choices</h3>
            <p>
                To turn off both analytics services, add <code>?acx_mode=off</code>{' '}
                to the end of a page URL such as https://darce.xyz/. The site saves this
                preference in a cookie and in localStorage. Add <code>?acx_mode=public</code> in
                the same way to clear the preference. A content blocker, a browser feature or
                add-on that stops some of the requests that a page makes, can also prevent
                analytics requests. This site does not check Do Not Track, a browser setting that
                asks sites not to track you. You can clear localStorage for this domain to remove
                the AltContext identifier, but a later visit creates a new one if analytics can
                run.
            </p>

            <h3>Contact</h3>
            <p>
                Questions about this policy: <a href="mailto:daniel.arce@gmail.com">daniel.arce@gmail.com</a>
            </p>
        </div>
    )
}

PrivacyPage.getLayout = (page: ReactElement) => {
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

export default PrivacyPage
