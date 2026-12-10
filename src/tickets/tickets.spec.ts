import { describe, it, expect } from 'vitest'
import { filters, newTicket, update } from './tickets.schemas.js'
describe('Ticket input', () => {
    it('rejects tenant and actor overrides', () =>
        expect(newTicket.safeParse({ subject: 'Help', body: 'Question', workspaceId: 'other' }).success).toBe(false))
    it('rejects empty updates and invalid paging', () => {
        expect(update.safeParse({}).success).toBe(false)
        expect(filters.safeParse({ page: '0' }).success).toBe(false)
    })
})
