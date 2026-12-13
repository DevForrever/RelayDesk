export function databaseUrl(value: string | undefined) {
    const url = URL.parse(value ?? '')
    if (!url?.hostname || !['postgres:', 'postgresql:'].includes(url.protocol)) {
        throw new Error('Set DATABASE_URL to a Neon PostgreSQL connection string')
    }
    return url
}

export function directDatabaseUrl(value: string | undefined) {
    const url = databaseUrl(value)
    if (url.hostname.endsWith('.neon.tech')) {
        url.hostname = url.hostname.replace(/^([^.]+)-pooler\./, '$1.')
    }
    return url
}
