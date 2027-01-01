import { useEffect, useLayoutEffect } from 'react'
import type { ReactElement, ReactNode } from 'react'
import type { NextPage } from 'next'
import type { AppProps, NextWebVitalsMetric } from 'next/app'
import Head from "next/head";
import Script from 'next/script'
import { useRouter } from 'next/router'
import { Theme } from '@radix-ui/themes'
// Only the variables of the root element. The styles of Radix components load
// with the order book, the one page that has them (OrderBook/radixStyles.ts).
import '@radix-ui/themes/tokens/colors/gray.css'
import '@radix-ui/themes/tokens/colors/cyan.css'
import '@radix-ui/themes/tokens/base.css'
import { HeaderDataProvider } from '../contexts/HeaderContext'
import { FooterDataProvider } from '../contexts/FooterContext'
import { BreadcrumbProvider } from '../contexts/BreadcrumbContext'
import { ThemeProvider, useTheme } from '../contexts/ThemeContext'
import ErrorBoundary from '../components/common/ErrorBoundary'
import { SITE_URL, SITE_TITLE, SITE_DESCRIPTION, SITE_NAME } from '../lib/seo'
import {
    analyticsConfig,
    initAnalytics,
    trackPageView,
    trackWebVital,
} from '../lib/telemetry/analytics'
import { GA_MEASUREMENT_ID } from '../lib/telemetry/ga'
import '../styles/global.scss'

export type NextPageWithLayout<P = object, IP = P> = NextPage<P, IP> & {
    getLayout?: (page: ReactElement) => ReactNode
}

type AppPropsWithLayout = AppProps & {
    Component: NextPageWithLayout
}

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

const ThemeSurface = ({ children }: { children: ReactNode }) => {
    const { appearance, isReady } = useTheme()
    useBeforePaint(() => {
        if (!isReady) return
        const isDark = appearance === 'dark'
        document.body.setAttribute('data-theme', appearance)
        document.body.classList.toggle('dark', isDark)
        document.body.classList.toggle('light', !isDark)
        document.body.classList.toggle('theme--dark', isDark)
        document.body.classList.toggle('theme--default', !isDark)
        document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', appearance)
    }, [appearance, isReady])

    // Radix inherits the document palette before hydration. After reading the
    // preference, its class and the document palette change in the same commit.
    return (
        <Theme
            appearance="inherit"
            className={isReady ? appearance : undefined}
            accentColor="cyan"
            grayColor="gray"
            radius="medium"
        >
            {children}
        </Theme>
    )
}

const AppShell = ({ Component, pageProps }: AppPropsWithLayout) => {
    const router = useRouter()

    useEffect(() => {
        trackPageView(router.asPath)

        const handleRouteChangeComplete = () => {
            trackPageView(window.location.pathname)
        }

        const stopAnalytics = initAnalytics()
        router.events.on('routeChangeComplete', handleRouteChangeComplete)

        return () => {
            router.events.off('routeChangeComplete', handleRouteChangeComplete)
            stopAnalytics()
        }
    }, [router.asPath, router.events])

    // Next.js otherwise scrolls to the top after the browser restores the position.
    useEffect(() => {
        router.beforePopState(state => {
            state.options.scroll = false
            return true
        })
        return () => router.beforePopState(() => true)
    }, [router])

    const rawPath = (router.asPath || '/').split(/[?#]/)[0] || '/'
    const canonicalPath = rawPath.endsWith('/') ? rawPath : `${rawPath}/`
    const getLayout = Component.getLayout ?? ((page) => page)

    return (
        <ThemeSurface>
            <HeaderDataProvider initialData={pageProps.headerData}>
            <FooterDataProvider initialData={pageProps.footerData}>
            <BreadcrumbProvider
                title={pageProps.breadcrumb ?? null}
                prev={pageProps.breadcrumbPrev ?? null}
                next={pageProps.breadcrumbNext ?? null}
            >
                <Head>
                    <meta key="description" name="description" content={SITE_DESCRIPTION} />
                    <meta name="author" content={SITE_NAME} />
                    <meta property="og:site_name" content={SITE_NAME} />
                    <meta property="og:type" content="website" />
                    <meta key="og:title" property="og:title" content={SITE_TITLE} />
                    <meta key="og:description" property="og:description" content={SITE_DESCRIPTION} />
                    <meta key="og:url" property="og:url" content={SITE_URL} />
                    <link rel="canonical" href={`${SITE_URL}${canonicalPath}`} />
                    <link rel="alternate" type="text/plain" href="/llms.txt" title="LLM Index" />
                    <link
                        rel="preload"
                        href="/fonts/GeistMonoVariableVF.woff2"
                        as="font"
                        type="font/woff2"
                        crossOrigin="anonymous"
                    />
                    <link
                        rel="preload"
                        href="/fonts/RobotoFlex-title.woff2"
                        as="font"
                        type="font/woff2"
                        crossOrigin="anonymous"
                    />
                    <link rel="icon" href="/favicon.ico" sizes="16x16" />
                    <link rel="icon" href="/favicon-32x32.png" sizes="32x32" />
                    <link rel="icon" href="/favicon-96x96.png" sizes="96x96" />
                    <link rel="apple-touch-icon" href="/apple-icon-180x180.png" />
                </Head>
                {analyticsConfig.gaEnabled && (
                    <>
                        <Script
                            src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
                            strategy="afterInteractive"
                        />
                        <Script id="ga4-init" strategy="afterInteractive">
                            {`
                                window.dataLayer = window.dataLayer || [];
                                function gtag(){dataLayer.push(arguments);}
                                window.gtag = gtag;
                                gtag('js', new Date());
                                gtag('config', '${GA_MEASUREMENT_ID}', { send_page_view: false });
                            `}
                        </Script>
                    </>
                )}
                <ErrorBoundary>
                    <div>
                        {getLayout(<Component {...pageProps} />)}
                    </div>
                </ErrorBoundary>
            </BreadcrumbProvider>
            </FooterDataProvider>
            </HeaderDataProvider>
        </ThemeSurface>
    )
}

const PortfolioApp = (props: AppPropsWithLayout) => (
    <ThemeProvider>
        <AppShell {...props} />
    </ThemeProvider>
)

export default PortfolioApp

export const reportWebVitals = (metric: NextWebVitalsMetric): void => {
    trackWebVital(metric)
}
