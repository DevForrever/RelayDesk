'use client'
import { useEffect, useState, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useTheme } from '@/shared/ui/common'
export function Providers({ children }: { children: ReactNode }) {
    const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 15000, retry: 1 } } }))
    useEffect(() => {
        const saved = localStorage.getItem('relay-theme')
        useTheme.getState().set(saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches)
    }, [])
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}
