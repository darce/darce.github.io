const TYPE_LABELS: Record<string, string> = {
    method: 'Method',
    note: 'Field note',
    experiment: 'Proposed evaluation',
}

const STATUS_LABELS: Record<string, string> = {
    running: 'In daily use',
    measured: 'Measured',
    registered: 'Evaluation proposed',
    rerun: 'Rerun planned',
    closed: 'Archive',
}

/** Translate research metadata into editorial labels. */
export function formatResearchBadge(kind: 'type' | 'status', value: string): string {
    const labels = kind === 'type' ? TYPE_LABELS : STATUS_LABELS
    if (Object.hasOwn(labels, value)) return labels[value]
    return kind === 'type' ? `Format: ${value}` : `Status: ${value}`
}

export function formatResearchMeta(type?: string, status?: string): string | null {
    if (type === 'experiment' && status === 'registered') return TYPE_LABELS.experiment
    if (type === 'note' && status === 'closed') return 'Interactive study'

    if (!type) return status ? formatResearchBadge('status', status) : null
    const label = formatResearchBadge('type', type)
    if (!status) return label

    const state = formatResearchBadge('status', status)
    return `${label}, ${state[0].toLowerCase()}${state.slice(1)}`
}
