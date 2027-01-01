function formatFigure({ src, alt, caption }) {
    const image = src && alt ? `![${alt}](/images/${src})` : ''
    const credit = caption && caption !== alt ? `*${caption}*` : ''
    return [image, credit].filter(Boolean).join('\n\n')
}

const fencedCode = /^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?^ {0,3}\1[ \t]*$/gm

function nestHeadings(text, top) {
    const code = []
    const prose = text.replace(fencedCode, block => `\uE000HEADING_FENCE_${code.push(block) - 1}\uE001`)
    const levels = Array.from(prose.matchAll(/^#{1,6}(?= )/gm), match => match[0].length)
    if (!levels.length) return text
    const shift = top - Math.min(...levels)
    return prose
        .replace(/^#{1,6}(?= )/gm, hashes => '#'.repeat(Math.min(6, hashes.length + shift)))
        .replace(/\uE000HEADING_FENCE_(\d+)\uE001/g, (_, index) => code[Number(index)])
}

function stripMdxComponents(content) {
    // Protect literal code before interpreting JSX/HTML. Components shown in a
    // code example are evidence, not layout wrappers to remove.
    const codeBlocks = []
    const protectedContent = content.replace(
        fencedCode,
        block => `\uE000PORTFOLIO_FENCE_${codeBlocks.push(block) - 1}\uE001`,
    )
    return protectedContent
        // A Figure carries editorial evidence, not runtime-only UI. Keep its
        // image alternative, caption, and any prose wrapped beside it. A Video
        // names its files without an ending, and its poster is the image.
        .replace(/<\/?(?:Row|Side|Band|MoreCode)\b(?:[^"'>]|"[^"]*"|'[^']*')*>/g, '')
        .replace(/<(Figure|Video|Drawing)\b((?:[^"'>]|"[^"]*"|'[^']*')*)>/g, (_match, component, attributes) => {
            const props = Object.fromEntries(Array.from(
                attributes.matchAll(/\s([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g),
                ([, key, double, single]) => [key, double ?? single],
            ))
            const { alt, caption, folder = 'research', name } = props
            const src = component === 'Drawing' && name ? `${folder}/${name}.svg` : props.src
            return formatFigure({ src: component === 'Video' && src ? `${src}-poster.webp` : src, alt, caption })
        })
        .replace(/<\/Figure>/g, '')
        // The provider supplies runtime state, but its children are the actual
        // explanation. Preserve them in the text export.
        .replace(/<\/?OrderBookProvider\b[^>]*>/g, '')
        // Remove JSX component tags like <OrderBook />, <Cube />, etc.
        .replace(/<[A-Z][A-Za-z]*\b[^>]*\/>/g, '')
        // The About page is authored as cards. Intro and CardGrid are layout
        // wrappers; an AboutCard is a titled section of the bio. Unwrap them
        // so the prose survives instead of being dropped with the tags.
        .replace(
            /<AboutCard\b[^>]*\btitle="([^"]*)"[^>]*>\s*([\s\S]*?)\s*<\/AboutCard>/g,
            (_match, title, body) => `### ${title}\n\n${body}`)
        .replace(/<\/?(Intro|CardGrid)>/g, '')
        // Remove JSX opening/closing tags
        .replace(/<[A-Z][A-Za-z]*\b[^>]*>[\s\S]*?<\/[A-Z][A-Za-z]*>/g, '')
        // Remove import statements
        .replace(/^import\s+.*$/gm, '')
        .replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/g,
            (_match, level, title) => `\n\n${'#'.repeat(Number(level))} ${title.trim()}\n\n`)
        .replace(/<a\b[^>]*?\shref\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/g, '[$3]($2)')
        // Remove remaining HTML tags but keep text content
        .replace(/<([a-z][a-z0-9]*)\b[^>]*>([\s\S]*?)<\/\1>/g, '$2')
        .replace(/<\/?([a-z][a-z0-9]*)\b[^>]*\/?>/g, '')
        // Collapse multiple blank lines
        .replace(/\n{3,}/g, '\n\n')
        .trim()
        .replace(/\uE000PORTFOLIO_FENCE_(\d+)\uE001/g,
            (_match, index) => codeBlocks[Number(index)])
}

module.exports = { formatFigure, nestHeadings, stripMdxComponents }
