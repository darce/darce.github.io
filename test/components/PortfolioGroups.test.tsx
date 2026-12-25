import { describe, it, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { auditAccessibility } from '../support/shell'
import PortfolioGroups, { groupPortfolioItems, PortfolioGroup } from '../../components/features/PortfolioGroups/PortfolioGroups'
import { ContentIndexData } from '../../types'

const item = (slug: string): ContentIndexData => ({
    slug,
    metaData: { title: slug, subtitle: `${slug} subtitle` },
} as ContentIndexData)

const makeGroups = (): PortfolioGroup[] => [
    { id: 'first-group', title: 'First group', description: 'One.', items: [item('a'), item('b')] },
    { id: 'second-group', title: 'Second group', description: 'Two.', items: [item('c')] },
]

const renderIndex = (groups: PortfolioGroup[] = makeGroups()) =>
    render(
        <main id="main-content">
            <PortfolioGroups section="projects" title="Work" description="Intro." groups={groups} />
        </main>
    ).container

describe('groupPortfolioItems', () => {
    it('drops empty groups and keeps uncategorised entries in a fallback group', () => {
        const fallback = { id: 'more', title: 'More', description: 'Rest.', presentation: 'list' } as const
        const included = item('included')
        const remaining = item('uncategorised')
        const definitions = [
            { id: 'has-items', title: 'Included', description: '', slugs: [included.slug] },
            { id: 'empty', title: 'Empty', description: '', slugs: ['missing'] },
        ]
        const groups = groupPortfolioItems([included, remaining], definitions, fallback)
        expect(groups.map(group => group.id)).toEqual([definitions[0].id, fallback.id])
        expect(groups[0].items).toEqual([included])
        expect(groups[1]).toEqual({ ...fallback, items: [remaining] })
    })

    it('places an item listed twice in the first group only', () => {
        const included = item('shared')
        const definitions = [
            { id: 'first', title: 'First', description: '', slugs: [included.slug] },
            { id: 'second', title: 'Second', description: '', slugs: [included.slug] },
        ]
        const groups = groupPortfolioItems([included], definitions, { id: 'more', title: 'More' })
        expect(groups.map(group => group.id)).toEqual([definitions[0].id])
        expect(groups[0].items).toEqual([included])
    })
})

describe('PortfolioGroups navigation', () => {
    it('gives every group a return path to the top of the index', () => {
        const groups = makeGroups()
        const container = renderIndex(groups)
        const sections = Array.from(container.querySelectorAll('section[aria-labelledby]'))
        expect(sections.length).toBe(groups.length)

        // A jump list with no way back leaves the site navigation off-screen
        // from the last group onward, which is most of the page on a phone.
        sections.forEach(section => {
            const back = Array.from(section.querySelectorAll('a')).find(a => a.getAttribute('href')?.startsWith('#') && !section.contains(container.querySelector(a.getAttribute('href')!)))
            expect(back, 'each group needs a "Back to top" link').toBeTruthy()
            const target = container.querySelector(back!.getAttribute('href')!)
            expect(target, 'the return link must resolve to an element on the page').not.toBeNull()
            // Scrolling without moving focus returns the eye and strands the
            // keyboard; the target has to be able to take focus.
            expect(target?.getAttribute('tabindex')).toBe('-1')
            ;(target as HTMLElement).focus()
            expect(target).toHaveFocus()
        })
    })

    it('points every topic link at a heading that exists', () => {
        const groups = makeGroups()
        const container = renderIndex(groups)
        const topics = Array.from(container.querySelectorAll('nav a'))
        expect(topics.length).toBe(groups.length)
        topics.forEach(link => {
            const id = link.getAttribute('href')!.slice(1)
            expect(container.querySelector(`[id="${id}"]`), `no heading for ${id}`).not.toBeNull()
        })
    })

    it('omits the jump list and return links when there is only one group', () => {
        const [group] = makeGroups()
        const container = renderIndex([group])
        expect(container.querySelector('nav')).toBeNull()
        expect(container.querySelector('section a[href^="#"]')).toBeNull()
    })

    it('has no axe violations', async () => {
        expect(await auditAccessibility(renderIndex())).toHaveNoViolations()
    })
})

describe('PortfolioGroups image loading', () => {
    const cards = (id: string, slugs: string[]): PortfolioGroup => ({
        id,
        title: id,
        items: slugs.map(slug => ({ slug, metaData: { title: slug, subtitle: slug, thumbnail: { src: `${slug}.svg`, alt: slug } } })),
    })
    const loadingOf = (groups: PortfolioGroup[]) => Array.from(
        renderIndex(groups).querySelectorAll('img'),
        image => [image.alt, image.getAttribute('loading'), image.getAttribute('fetchpriority')],
    )

    it('loads only the first images of the first group at once', () => {
        expect(loadingOf([cards('first', ['a', 'b', 'c', 'd']), cards('second', ['e', 'f'])])).toEqual([
            ['a', 'eager', 'high'],
            ['b', 'eager', 'high'],
            ['c', 'eager', 'high'],
            ['d', 'lazy', null],
            ['e', 'lazy', null],
            ['f', 'lazy', null],
        ])
    })

    it('takes the first group with cards when a list opens the page', () => {
        const list: PortfolioGroup = { ...cards('list', ['a']), presentation: 'list' }
        expect(loadingOf([list, cards('first', ['b']), cards('second', ['c'])])).toEqual([
            ['b', 'eager', 'high'],
            ['c', 'lazy', null],
        ])
    })
})

describe('PortfolioGroups presentation', () => {
    it('omits introduction paragraphs for missing, empty, and whitespace-only descriptions', () => {
        const container = renderIndex([
            { id: 'missing', title: 'Missing description', items: [item('a')] },
            { id: 'empty', title: 'Empty description', description: '', items: [item('b')] },
            { id: 'blank', title: 'Blank description', description: '  ', items: [item('c')] },
        ])

        expect(container.querySelectorAll('section[aria-labelledby] header h3')).toHaveLength(3)
        expect(container.querySelector('section[aria-labelledby] header p')).toBeNull()
    })

    it('renders an accessible study list with linked headings and subtitles', async () => {
        const study = {
            slug: 'rotation-matrices',
            metaData: {
                title: '3D Without Canvas or WebGL',
                subtitle: 'Rotation matrices and perspective projection',
                thumbnail: { src: 'research/rotation-perspective.svg', alt: 'An eye in front of a screen' },
            },
        }
        const groups = groupPortfolioItems([study], [
            { id: 'studies-and-references', title: 'Studies & references', presentation: 'list', slugs: [study.slug] },
        ], { id: 'further-studies', title: 'Further studies' })
        const { container } = render(
            <main>
                <h1>Daniel Arcé</h1>
                <PortfolioGroups section="research" title="Research" description="Intro." groups={groups} />
            </main>
        )

        const group = screen.getByRole('region', { name: 'Studies & references' })
        const list = within(group).getByRole('list')
        const row = within(list).getByRole('listitem')
        const link = within(row).getByRole('link')
        expect(list.tagName).toBe('UL')
        expect(row.tagName).toBe('LI')
        expect(link).toHaveAttribute('href', '/research/rotation-matrices')
        expect(within(link).getByRole('heading', { level: 4, name: study.metaData.title })).toBeInTheDocument()
        expect(link).toHaveTextContent(study.metaData.subtitle)
        expect(within(list).queryByRole('img')).not.toBeInTheDocument()
        expect(await auditAccessibility(container)).toHaveNoViolations()
    })
})
