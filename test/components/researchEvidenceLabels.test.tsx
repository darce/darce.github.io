import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { serialize } from 'next-mdx-remote/serialize'
import ProjectDetails from '../../components/features/ProjectDetails/ProjectDetails'
import SectionCards from '../../components/features/SectionCards/SectionCards'
import { formatResearchBadge, formatResearchMeta } from '../../lib/researchEvidenceLabels'
import { baseMetaSchema, contentItemSchema } from '../../lib/schemas'

describe('research evidence labels', () => {
    it('explains every supported vocabulary value rather than exposing bare taxonomy', () => {
        const vocabularies = {
            type: baseMetaSchema.shape.type.unwrap().options,
            status: baseMetaSchema.shape.status.unwrap().options,
        }
        for (const kind of ['type', 'status'] as const) {
            for (const value of vocabularies[kind]) {
                const label = formatResearchBadge(kind, value)
                expect(label.trim()).not.toBe(value)
                expect(label).not.toMatch(/^(Format|Status):/)
            }
        }
    })
    it.each(['a future evidence term', 'constructor', '__proto__'])('identifies the category of unknown value %s', unknown => {
        expect(formatResearchBadge('type', unknown)).toBe(`Format: ${unknown}`)
        expect(formatResearchBadge('status', unknown)).toBe(`Status: ${unknown}`)
    })

    it.each([
        { type: 'method', status: 'running', label: 'Method, in daily use' },
        { type: 'experiment', status: 'registered', label: 'Proposed evaluation' },
        { type: 'note', status: 'closed', label: 'Interactive study' },
        { type: 'note', status: 'running', label: 'Field note, in daily use' },
        { type: 'method', status: 'rerun', label: 'Method, rerun planned' },
        { type: 'method', status: undefined, label: 'Method' },
        { type: undefined, status: 'measured', label: 'Measured' },
        { type: undefined, status: undefined, label: null },
    ])('formats $type and $status as $label', ({ type, status, label }) => {
        expect(formatResearchMeta(type, status)).toBe(label)
    })

    it('shows the thumbnail credit and omits research badges on cards', () => {
        const credit = 'On Kawara, DEC. 29, 1977'
        const caption = 'Acrylic on canvas. Solomon R. Guggenheim Museum, New York.'
        const metaData = contentItemSchema.parse({
            articleLayout: 'steps',
            title: 'Project Memory Outside the Conversation',
            subtitle: 'The record and retrieval layer behind WorkBay',
            type: 'method',
            status: 'running',
            thumbnail: {
                src: 'research/dec-29-1977-on-kawara.jpg',
                alt: 'A date painted in white on a red canvas',
                credit: ` ${credit} `,
                caption,
            },
        })
        render(<SectionCards section="research" items={[{ slug: 'agent-memory', metaData }]} />)

        const card = screen.getByRole('link', { name: /Project Memory Outside the Conversation/ })
        expect(within(card).getByText(credit).textContent).toBe(credit)
        expect(card).not.toHaveTextContent(caption)
        expect(card).not.toHaveTextContent(/Format:|Evidence:|Status:|\bmethod\b|in daily use|\brunning\b/i)
    })

    it('puts one editorial metadata paragraph immediately below the article title', async () => {
        const project = {
            slug: 'agent-memory',
            metaData: {
                articleLayout: 'steps',
                title: 'Project Memory Outside the Conversation',
                type: 'method',
                status: 'running',
            } as const,
            mdxSource: await serialize('The project record is available after the conversation ends.'),
        }
        render(<ProjectDetails project={project} />)

        const heading = screen.getByRole('heading', { level: 2, name: project.metaData.title })
        expect(heading.nextElementSibling).toBe(screen.getByText('Method, in daily use', { selector: 'p' }))
    })
})
