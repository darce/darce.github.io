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
    const description = 'Notes on visual search, persistent project memory, and interface critique from daily engineering practice.'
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
                <title>Research — {SITE_NAME}</title>
                <meta key="description" name="description" content={description} />
                <meta key="og:title" property="og:title" content={`Research — ${SITE_NAME}`} />
                <meta key="og:description" property="og:description" content={description} />
                <meta key="og:url" property="og:url" content={`${SITE_URL}/research/`} />
                <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListJsonLd) }} />
            </Head>
            <PortfolioGroups
                section="research"
                title="Research"
                description="Notes on visual search, persistent project memory, and interface critique—written from daily engineering practice rather than theory. Essays on memory and critique are paired with works of contemporary art."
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
