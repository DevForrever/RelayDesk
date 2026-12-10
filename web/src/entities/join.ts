import { z } from 'zod'

const invitation = z.strictObject({ invite: z.string().regex(/^[0-9a-f]{64}$/), expiresAt: z.number() })
const portal = z.strictObject({ portal: z.uuid(), expiresAt: z.number() })
const intent = z.union([invitation, portal])
const key = 'relay-join'
export type JoinIntent = z.infer<typeof intent>

export function saveJoin(url: URL) {
    const invite = new URLSearchParams(url.hash.slice(1)).get('invite')
    const expiresAt = Date.now() + 7 * 86400000
    const parsed = intent.safeParse(
        invite ? { invite, expiresAt } : { portal: url.searchParams.get('portal'), expiresAt }
    )
    if (parsed.success) localStorage.setItem(key, JSON.stringify(parsed.data))
}
export function readJoin(): JoinIntent | null {
    const value = localStorage.getItem(key)
    if (!value) return null
    // Verification emails can open a new tab in the same browser.
    try {
        const parsed = intent.safeParse(JSON.parse(value))
        if (parsed.success && parsed.data.expiresAt > Date.now()) return parsed.data
    } catch {
        /* Discard stale browser storage. */
    }
    clearJoin()
    return null
}
export function clearJoin() {
    localStorage.removeItem(key)
}
