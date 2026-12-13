'use client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { type ReactNode, useEffect, useState } from 'react'

export function Providers({ children }: { children: ReactNode }) {
    const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 15000, retry: 1 } } }))
    useEffect(() => {
        const saved = localStorage.getItem('relay-theme')
        document.documentElement.dataset.theme =
            saved || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
    }, [])
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}
