import siteMeta from './siteMeta.json'

export const SITE_URL = 'https://darce.xyz'
export const SITE_NAME = 'Daniel Arcé'
export const SITE_TITLE = 'Daniel Arcé — Software & Interfaces for Media and Archives'
export const SITE_DESCRIPTION = siteMeta.description

export const personJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: 'Daniel Arcé',
    url: SITE_URL,
    jobTitle: 'Software & Interface Engineer',
    description: SITE_DESCRIPTION,
    email: 'mailto:daniel.arce@gmail.com',
    sameAs: [
        'https://github.com/darce',
        'https://meanbias.com',
        'https://www.linkedin.com/in/danarce/',
    ],
    knowsAbout: [
        'Interaction design',
        'Front-end development',
        'Human-AI interaction',
        'Accessibility',
        'Design systems',
        'Semantic search',
        'Prototyping',
        'React',
        'TypeScript',
    ],
}

export const websiteJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: SITE_URL,
    description: SITE_DESCRIPTION,
    author: {
        '@type': 'Person',
        name: 'Daniel Arcé',
    },
}
