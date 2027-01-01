interface HastNode {
    type: string
    value?: string
    properties?: Record<string, unknown>
    children?: HastNode[]
}

const isInlineFormula = ({ properties }: HastNode): boolean =>
    Array.isArray(properties?.className) && properties.className.includes('math-inline')

/**
 * A browser can break a line between an inline formula and the comma, full stop
 * or hyphen after it. This puts the mark and its word inside the formula's
 * element, which stays on one line.
 */
export const rehypeFormulaPunctuation = () => function visit(node: HastNode): void {
    node.children?.forEach((child, index, siblings) => {
        const next = siblings[index + 1]
        if (!isInlineFormula(child)) {
            visit(child)
            return
        }
        const mark = next?.type === 'text' ? next.value?.match(/^[^\s\p{L}\p{N}]\S*/u)?.[0] : undefined
        if (!mark) return
        child.children?.push({ type: 'text', value: mark })
        next.value = next.value!.slice(mark.length)
    })
}
