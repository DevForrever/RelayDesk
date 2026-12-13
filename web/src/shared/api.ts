import { type QueryKey, useMutation, useQueryClient } from '@tanstack/react-query'

export const apiOrigin = process.env.NEXT_PUBLIC_API_ORIGIN || 'http://localhost:4100'

export async function api<T = unknown>(
    path: string,
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE' = 'GET',
    body?: unknown
): Promise<T> {
    const response = await fetch(`${apiOrigin}/api${path}`, {
        method,
        credentials: 'include',
        signal: AbortSignal.timeout(15000),
        headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    }).catch(() => {
        throw new Error('Cannot reach the server. Check your connection.')
    })

    if (!response.ok) {
        const error: unknown = await response.json().catch(() => null)
        if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
            throw new Error(error.message)
        }
        throw new Error('Request failed. Check the details and try again.')
    }
    return response.json()
}

export function useAction<T, V = void>(
    affected: readonly QueryKey[],
    mutationFn: (body: V) => Promise<T>,
    after?: (value: T) => void
) {
    const client = useQueryClient()
    return useMutation({
        mutationFn,
        onSuccess: async (value) => {
            await Promise.all(affected.map((queryKey) => client.invalidateQueries({ queryKey })))
            after?.(value)
        }
    })
}
