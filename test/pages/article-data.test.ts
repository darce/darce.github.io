import { describe, expect, it } from 'vitest'
import { getStaticProps } from '../../pages/[section]/[slug]'
import { getMdxIndexContent } from '../../lib/getMdxContent'
import { articles } from '../support/content'

describe('the data that an article page sends', () => {
    it.each(['projects', 'research'] as const)('%s: lists the section with slug, title and subtitle only', async section => {
        const { slug } = articles.find(article => article.section === section)!
        const result = await getStaticProps({ params: { section, slug } })
        if (!('props' in result)) throw new Error('Expected props')
        const { items } = await result.props

        const { parsedMdxArray } = await getMdxIndexContent({ subDir: section })
        expect(parsedMdxArray).toHaveLength(articles.filter(article => article.section === section).length)
        expect(items).toStrictEqual(parsedMdxArray.map(item => ({
            slug: item.slug,
            metaData: { title: item.metaData.title, subtitle: item.metaData.subtitle },
        })))
    })
})
