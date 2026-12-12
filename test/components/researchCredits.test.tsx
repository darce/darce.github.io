import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import SectionCards from '../../components/features/SectionCards/SectionCards'
import { getMdxIndexContent } from '../../lib/getMdxContent'

describe('research artwork credits', () => {
    it('preserves thumbnail credits from MDX and renders them on research cards', async () => {
        const expectedCredits = [
            ['agent-memory', 'On Kawara, DEC. 29, 1977'],
            ['interrogating-agent-memory', 'Katherine Bradford, Swimmers Under Orange Moon, 2025'],
            ['economics-of-agent-memory', 'Danica Phelps, Stripe Drawing, 2013'],
            ['heuristics-canon', 'Jasper Johns, Ventriloquist, 1986'],
        ] as const
        const { parsedMdxArray } = await getMdxIndexContent({ subDir: 'research' })

        const artEssays = expectedCredits.map(([slug, credit]) => {
            const essay = parsedMdxArray.find((item) => item.slug === slug)
            if (!essay) throw new Error(`Missing research essay ${slug}`)

            expect(essay.metaData.thumbnail?.credit, `thumbnail credit for ${slug}`).toBe(credit)
            return essay
        })

        render(<SectionCards section="research" items={artEssays} headingLevel={4} />)

        for (const [, credit] of expectedCredits) {
            expect(screen.getByText(credit)).toBeInTheDocument()
        }
    })
})
