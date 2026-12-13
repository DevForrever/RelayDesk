import type { NextConfig } from 'next'

const config: NextConfig = {
    poweredByHeader: false,
    turbopack: {
        rules: { '*.css': { loaders: ['@tailwindcss/turbopack'] } }
    },
    async headers() {
        return [
            {
                source: '/:path*',
                headers: [
                    { key: 'X-Content-Type-Options', value: 'nosniff' },
                    { key: 'Referrer-Policy', value: 'no-referrer' },
                    {
                        key: 'Content-Security-Policy',
                        value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'"
                    },
                    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' }
                ]
            }
        ]
    }
}
export default config
