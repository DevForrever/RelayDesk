import { z } from 'zod'
import { priority, status } from '../db/schema.js'

const body = z.string().trim().min(1).max(12000)
const properties = {
    status: z.enum(status.enumValues).optional(),
    priority: z.enum(priority.enumValues).optional(),
    category: z.string().trim().min(1).max(60).optional()
}

export const newTicket = z.strictObject({
    subject: z.string().trim().min(1).max(180),
    body,
    category: properties.category
})
export const reply = z.strictObject({ body, kind: z.enum(['reply', 'note']).default('reply') })
export const update = z
    .strictObject({
        ...properties,
        tags: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
        assigneeId: z.string().min(1).max(128).nullable().optional()
    })
    .refine((value) => Object.keys(value).length > 0)
export const filters = z.strictObject({
    q: z.string().max(180).optional(),
    ...properties,
    tag: z.string().max(40).optional(),
    assignee: z.string().max(128).optional(),
    sort: z.enum(['recent', 'oldest', 'priority']).default('recent'),
    page: z.coerce.number().int().min(1).max(100000).default(1)
})
