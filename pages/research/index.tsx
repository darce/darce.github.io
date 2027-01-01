import { ReactElement } from 'react'
import Head from 'next/head'
import type { NextPageWithLayout } from '../_app'
import { getMdxContent, getMdxIndexContent } from '../../lib/getMdxContent'
import { ContentIndexData } from '../../types'
import Layout from '../../components/layout/Layout'
import PortfolioGroups, { groupPortfolioItems, GroupDefinition } from '../../components/features/PortfolioGroups/PortfolioGroups'
import { SITE_URL, SITE_NAME } from '../../lib/seo'

const GROUPS: GroupDefinition[] = [
    {
        id: 'essays',
        title: 'Essays',
        presentation: 'cards',
        slugs: [
            'agent-memory',
            'interrogating-agent-memory',
            'economics-of-agent-memory',
            'heuristics-canon',
            'visual-search-workbench-process',
        ],
    },
    {
        id: 'studies-and-references',
        title: 'Studies & references',
        presentation: 'list',
        slugs: ['visual-search-workbench-screen-reference', 'rotation-matrices', 'order-book'],
    },
]

interface ResearchProps {
    researchData: ContentIndexData[]
}

const Research: NextPageWithLayout<ResearchProps> = ({ researchData }) => {
    const pageTitle = `Research by ${SITE_NAME}`
    const description = 'From my daily work: how AI coding assistants can use earlier decisions, how to critique design and code, and how to find photographs without keywords.'
    const groups = groupPortfolioItems(researchData, GROUPS, {
        id: 'further-studies',
        title: 'Further studies',
        presentation: 'list',
    })
    const orderedItems = groups.flatMap(group => group.items)
    const itemListJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: 'Research',
        itemListElement: orderedItems.map((item, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            url: `${SITE_URL}/research/${item.slug}/`,
            name: item.metaData.title ?? item.slug,
        })),
    }
    return (
        <>
            <Head>
                <title>{pageTitle}</title>
                <meta key="description" name="description" content={description} />
                <meta key="og:title" property="og:title" content={pageTitle} />
                <meta key="og:description" property="og:description" content={description} />
                <meta key="og:url" property="og:url" content={`${SITE_URL}/research/`} />
                <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListJsonLd) }} />
            </Head>
            <PortfolioGroups
                section="research"
                title="Research"
                description="These texts come from my own daily work. Some essays ask how an AI coding assistant, a program that writes code, can use what was decided in earlier sessions, and what that costs. Others are about rules for the critique of design, code and writing, and about how to find a photograph without keywords. The essays on assistants and critique each stand beside a work of contemporary art. One study is a tour of Visual Search Workbench, my Mac app for photographs. The others explain how arithmetic turns a cube on screen, and how to read a live order book, the list of offers in a market."
                groups={groups}
            />
        </>
    )
}

Research.getLayout = (page: ReactElement) => <Layout>{page}</Layout>

export const getStaticProps = async () => {
    const contentProps = await getMdxIndexContent({ subDir: 'research' })
    const headerProps = await getMdxIndexContent({ subDir: 'header' })
    const footerProps = await getMdxContent({ subDir: 'footer' })
    return {
        props: {
            researchData: contentProps.parsedMdxArray,
            headerData: headerProps.parsedMdxArray,
            footerData: footerProps.parsedMdxArray,
        },
    }
}

export default Research
