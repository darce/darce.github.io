import { ReactElement } from 'react'
import Head from 'next/head'
import type { NextPageWithLayout } from './_app'
import { getMdxContent, getMdxIndexContent } from '../lib/getMdxContent'
import { ContentIndexData } from '../types'
import Layout from '../components/layout/Layout'
import PortfolioGroups, { groupPortfolioItems, GroupDefinition } from '../components/features/PortfolioGroups/PortfolioGroups'
import { SITE_URL, SITE_NAME } from '../lib/seo'

const GROUPS: GroupDefinition[] = [
    {
        id: 'work-with-teams',
        title: 'Production work with teams',
        slugs: ['photoshelter', 'msnbc', 'apple'],
    },
    {
        id: 'independent-tools',
        title: 'Independent tools & applications',
        slugs: ['visual-search-workbench', 'altcontext', 'workbay'],
    },
    {
        id: 'archives-and-exhibitions',
        title: 'Archives & exhibitions',
        slugs: ['texting-syria', 'barbarabeirne', 'bauhausdances'],
    },
]

interface WorkProps {
    projectsData: ContentIndexData[]
}

const Work: NextPageWithLayout<WorkProps> = ({ projectsData }) => {
    const description = 'Production interfaces, independent macOS and WordPress tools, and archival exhibitions built around photographs, video, and editorial workflows.'
    const groups = groupPortfolioItems(projectsData, GROUPS, { id: 'more-work', title: 'Further work' })
    const orderedItems = groups.flatMap(group => group.items)
    const itemListJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: 'Work',
        itemListElement: orderedItems.map((item, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            url: `${SITE_URL}/projects/${item.slug}/`,
            name: item.metaData.title ?? item.slug,
        })),
    }
    return (
        <>
            <Head>
                <title>Work — {SITE_NAME}</title>
                <meta key="description" name="description" content={description} />
                <meta key="og:title" property="og:title" content={`Work — ${SITE_NAME}`} />
                <meta key="og:description" property="og:description" content={description} />
                <meta key="og:url" property="og:url" content={`${SITE_URL}/work/`} />
                <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListJsonLd) }} />
            </Head>
            <PortfolioGroups
                section="projects"
                title="Work"
                description={description}
                groups={groups}
            />
        </>
    )
}

Work.getLayout = (page: ReactElement) => <Layout>{page}</Layout>

export const getStaticProps = async () => {
    const contentProps = await getMdxIndexContent({ subDir: 'projects' })
    const headerProps = await getMdxIndexContent({ subDir: 'header' })
    const footerProps = await getMdxContent({ subDir: 'footer' })
    return {
        props: {
            projectsData: contentProps.parsedMdxArray,
            headerData: headerProps.parsedMdxArray,
            footerData: footerProps.parsedMdxArray,
        },
    }
}

export default Work
