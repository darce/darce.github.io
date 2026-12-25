import React from 'react'
import Link from 'next/link'
import { ContentIndexData } from '../../../types'
import { ContentSection, buildItemPath } from '../../../lib/routes'
import SectionCards from '../SectionCards/SectionCards'
import styles from './PortfolioGroups.module.scss'

export interface GroupDefinition {
    id: string
    title: string
    description?: string
    presentation?: 'cards' | 'list'
    slugs: string[]
}

export interface PortfolioGroup extends Omit<GroupDefinition, 'slugs'> {
    items: ContentIndexData[]
}

/** Preserve uncategorised entries, omit empty groups, and show each slug once. */
export function groupPortfolioItems(
    items: ContentIndexData[],
    definitions: GroupDefinition[],
    fallback: Omit<GroupDefinition, 'slugs'>,
): PortfolioGroup[] {
    const bySlug = new Map(items.map(item => [item.slug, item]))
    const used = new Set<string>()
    const groups: PortfolioGroup[] = []
    for (const definition of definitions) {
        const selected: ContentIndexData[] = []
        for (const slug of definition.slugs) {
            const item = bySlug.get(slug)
            if (item && !used.has(slug)) {
                selected.push(item)
                used.add(slug)
            }
        }
        if (selected.length) {
            groups.push({
                id: definition.id,
                title: definition.title,
                description: definition.description,
                presentation: definition.presentation,
                items: selected,
            })
        }
    }
    const remaining = items.filter(item => {
        if (used.has(item.slug)) return false
        used.add(item.slug)
        return true
    })
    if (remaining.length) groups.push({ ...fallback, items: remaining })
    return groups
}

interface PortfolioGroupsProps {
    section: ContentSection
    title: string
    description: string
    groups: PortfolioGroup[]
}

const PortfolioGroups: React.FC<PortfolioGroupsProps> = ({ section, title, description, groups }) => {
    const topId = `${section}-index-top`
    // The topic list sends the reader down the page; without a matching return
    // the top-level navigation is off-screen from the last group onward, which
    // is the longest part of the page on a phone.
    const showJumpNav = groups.length > 1
    const firstCards = groups.find(group => group.presentation !== 'list')

    return (
        <div className={styles.index}>
            {/* tabIndex lets focus, not just the scroll position, come back
                here — a fragment jump to a non-focusable element leaves a
                keyboard user where they were. The site name in the header is
                the page's single h1, so the title sits at h2 and the outline
                reads site > page > group > card. */}
            <header className={styles.intro} id={topId} tabIndex={-1}>
                <h2>{title}</h2>
                <p>{description}</p>
            </header>
            {showJumpNav && (
                <nav aria-label={`${title} topics`} className={styles.topics}>
                    <ul>
                        {groups.map(group => <li key={group.id}><a href={`#${group.id}`}>{group.title}</a></li>)}
                    </ul>
                </nav>
            )}
            {groups.map(group => (
                <section key={group.id} className={styles.group} aria-labelledby={group.id}>
                    <header className={styles.groupIntro}>
                        <h3 id={group.id} tabIndex={-1}>{group.title}</h3>
                        {group.description?.trim() && <p>{group.description}</p>}
                    </header>
                    {group.presentation === 'list' ? (
                        <ul className={styles.studyList} role="list">
                            {group.items.map(item => (
                                <li key={item.slug}>
                                    <Link href={buildItemPath(section, item.slug)} className={styles.studyLink}>
                                        <h4 className={styles.studyTitle}>{item.metaData.title}</h4>
                                        <p className={styles.studySubtitle}>{item.metaData.subtitle}</p>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <SectionCards section={section} items={group.items} headingLevel={4} priority={group === firstCards} />
                    )}
                    {showJumpNav && (
                        <p className={styles.backToTop}>
                            <a href={`#${topId}`}>Back to top</a>
                        </p>
                    )}
                </section>
            ))}
            {!groups.length && <p>No entries are available yet.</p>}
        </div>
    )
}

export default PortfolioGroups
