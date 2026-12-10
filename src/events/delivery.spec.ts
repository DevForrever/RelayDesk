import { EventEmitter } from 'node:events'
import { createHmac } from 'node:crypto'
import { describe, it, expect, vi } from 'vitest'
import { deliver, destination } from './delivery.js'
const capture = vi.hoisted(() => ({ body: '', headers: {} as Record<string, string>, code: 204 }))
vi.mock('node:dns/promises', () => ({ lookup: async () => [{ address: '8.8.8.8', family: 4 }] }))
vi.mock('node:https', () => ({
    request: (
        _url: URL,
        options: { headers: Record<string, string> },
        respond: (r: { statusCode: number; destroy: () => void }) => void
    ) => {
        capture.headers = options.headers
        return Object.assign(new EventEmitter(), {
            end: (body: string) => {
                capture.body = body
                respond({ statusCode: capture.code, destroy: () => {} })
            }
        })
    }
}))
describe('Signed webhook delivery', () => {
    it('signs the exact transmitted bytes and preserves the stable delivery ID', async () => {
        const body = JSON.stringify({ event: 'ticket.created' })
        await deliver('https://receiver.example/events', body, 'event-id', 'testing-key')
        expect(capture.body).toBe(body)
        expect(capture.headers['x-relaydesk-id']).toBe('event-id')
        expect(capture.headers['x-relaydesk-signature']).toBe(
            createHmac('sha256', 'testing-key')
                .update(capture.headers['x-relaydesk-timestamp'] + '.' + body)
                .digest('hex')
        )
    })
    it('treats redirects as unsuccessful deliveries', async () => {
        capture.code = 302
        await expect(deliver('https://receiver.example/events', '{}', 'event-id', 'testing-key')).rejects.toThrow(
            'rejected'
        )
    })
})

describe('Webhook destinations', () => {
    it.each([
        'https://127.0.0.1',
        'https://[::1]',
        'https://169.254.169.254',
        'http://example.com',
        'https://user:pass@example.com'
    ])('rejects unsafe destination %s', async (url) => {
        await expect(destination(url)).rejects.toThrow()
    })
})
