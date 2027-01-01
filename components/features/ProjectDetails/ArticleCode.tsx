import React from 'react'

const ArticleCode = ({ children, onKeyDown, ...props }: React.ComponentPropsWithoutRef<'pre'>) => {
    return <pre {...props} tabIndex={0} aria-label="Code example" onKeyDown={event => {
        onKeyDown?.(event)
        const region = event.currentTarget
        if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || region.scrollWidth <= region.clientWidth) return
        // Native horizontal arrow animation can outlive a subsequent Home/End.
        // Keep these commands discrete so the last key determines the position;
        // Tab and vertical keys retain their native behavior.
        let left: number
        switch (event.key) {
            case 'ArrowLeft': left = region.scrollLeft - 40; break
            case 'ArrowRight': left = region.scrollLeft + 40; break
            case 'Home': left = 0; break
            case 'End': left = region.scrollWidth; break
            default: return
        }
        event.preventDefault()
        region.scrollTo({ left, behavior: 'instant' })
    }}>{children}</pre>
}

export default ArticleCode
