import axios from 'axios'
import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query'
export const apiOrigin = process.env.NEXT_PUBLIC_API_ORIGIN || 'http://localhost:4100'
export const api = axios.create({ baseURL: apiOrigin + '/api', withCredentials: true, timeout: 15000 })
export function errorText(e: unknown) {
    if (axios.isAxiosError(e)) {
        const message: unknown = e.response?.data?.message
        if (typeof message === 'string') return message
        return e.response
            ? 'Request failed. Check the details and try again.'
            : 'Cannot reach the server. Check your connection.'
    }
    return e instanceof Error ? e.message : 'Request failed'
}
export async function read<T>(path: string, params?: Record<string, string | number>) {
    return (await api.get<T>(path, { params })).data
}
export function useAction<T, V>(
    affected: readonly QueryKey[],
    fn: (body: V) => Promise<T>,
    after?: (value: T) => void
) {
    const client = useQueryClient()
    return useMutation({
        mutationFn: fn,
        onSuccess: async (value) => {
            await Promise.all(affected.map((queryKey) => client.invalidateQueries({ queryKey })))
            after?.(value)
        }
    })
}
