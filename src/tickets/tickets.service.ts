import { isDeepStrictEqual } from 'node:util'
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { and, arrayContains, asc, count, desc, eq, ilike, ne, or, type SQLWrapper, sql } from 'drizzle-orm'
import type { z } from 'zod'
import { db, type Transaction } from '../db/database.js'
import { deliveries, entries, hooks, members, notices, tickets, user } from '../db/schema.js'
// biome-ignore lint/style/useImportType: Nest needs the runtime constructor for dependency injection.
import { EventsGateway } from '../events/events.gateway.js'
import { activeMembers, type Membership, staff } from '../identity/access.js'
import { type filters, type newTicket, type reply, update } from './tickets.schemas.js'

type Ticket = typeof tickets.$inferSelect

const updateFields = update.keyof().options
const pageSize = 30
const eventLabels = {
    'ticket.created': 'New ticket',
    'ticket.reply': 'New reply',
    'ticket.note': 'Internal note',
    'ticket.updated': 'Ticket updated'
}

const visibleTickets = (member: Membership) =>
    and(
        eq(tickets.workspaceId, member.workspaceId),
        member.role === 'customer' ? eq(tickets.requesterId, member.userId) : undefined
    )

const activeStaff = (workspaceId: string) => and(activeMembers(workspaceId), ne(members.role, 'customer'))

async function getTicket(member: Membership, id: string, tx?: Transaction) {
    const where = and(visibleTickets(member), eq(tickets.id, id))
    const query = (tx ?? db).select().from(tickets).where(where)
    const [ticket] = await (tx ? query.for('update') : query)
    if (!ticket) throw new NotFoundException()
    return ticket
}

async function recordTicketEvent(
    tx: Transaction,
    member: Membership,
    ticket: Ticket,
    event: keyof typeof eventLabels,
    includeRequester = event !== 'ticket.note'
) {
    const { workspaceId, userId: actorId } = member
    const title = `${eventLabels[event]} · ${ticket.subject}`
    const audience = await tx
        .select({ id: members.userId })
        .from(members)
        .where(
            and(
                activeMembers(workspaceId),
                or(ne(members.role, 'customer'), includeRequester ? eq(members.userId, ticket.requesterId) : undefined)
            )
        )
    const recipientIds = audience.map(({ id }) => id)
    const notifications = recipientIds
        .filter((userId) => userId !== actorId)
        .map((userId) => ({ workspaceId, userId, ticketId: ticket.id, title }))
    if (notifications.length) await tx.insert(notices).values(notifications)

    const body = JSON.stringify({
        event,
        workspaceId,
        ticketId: ticket.id,
        number: ticket.number,
        status: ticket.status,
        occurredAt: new Date()
    })
    await tx.execute(sql`
        insert into ${deliveries} (hook_id, body)
        select ${hooks.id}, ${body} from ${hooks} where ${hooks.workspaceId} = ${workspaceId}
    `)
    return recipientIds
}

@Injectable()
export class TicketsService {
    constructor(private readonly events: EventsGateway) {}

    async list(member: Membership, filter: z.infer<typeof filters>) {
        const { q, status, priority, category, tag, assignee, sort, page } = filter
        const where = and(
            visibleTickets(member),
            q ? or(ilike(tickets.subject, `%${q}%`), sql`${tickets.number}::text = ${q.replace(/^#/, '')}`) : undefined,
            status ? eq(tickets.status, status) : undefined,
            priority ? eq(tickets.priority, priority) : undefined,
            category ? eq(tickets.category, category) : undefined,
            tag ? arrayContains(tickets.tags, [tag]) : undefined,
            assignee ? eq(tickets.assigneeId, assignee) : undefined
        )
        const order = {
            oldest: asc(tickets.createdAt),
            priority: desc(tickets.priority),
            recent: desc(tickets.updatedAt)
        }[sort]
        const [items, total] = await Promise.all([
            db
                .select({
                    id: tickets.id,
                    number: tickets.number,
                    subject: tickets.subject,
                    status: tickets.status,
                    priority: tickets.priority,
                    category: tickets.category,
                    updatedAt: tickets.updatedAt,
                    requester: user.name,
                    assigneeId: tickets.assigneeId
                })
                .from(tickets)
                .innerJoin(user, eq(user.id, tickets.requesterId))
                .where(where)
                .orderBy(order, desc(tickets.number))
                .limit(pageSize)
                .offset((page - 1) * pageSize),
            db.$count(tickets, where)
        ])
        return { items, total }
    }

    async detail(member: Membership, id: string) {
        const ticket = await getTicket(member, id)
        const thread = await db
            .select({
                id: entries.id,
                author: user.name,
                kind: entries.kind,
                body: entries.body,
                createdAt: entries.createdAt
            })
            .from(entries)
            .innerJoin(user, eq(user.id, entries.authorId))
            .where(and(eq(entries.ticketId, id), member.role === 'customer' ? eq(entries.kind, 'reply') : undefined))
            .orderBy(asc(entries.createdAt), asc(entries.id))
        return { ...ticket, entries: thread }
    }

    async create(member: Membership, input: z.infer<typeof newTicket>) {
        const { subject, category, body } = input
        const { ticket, recipientIds } = await db.transaction(async (tx) => {
            const [ticket] = await tx
                .insert(tickets)
                .values({ workspaceId: member.workspaceId, requesterId: member.userId, subject, category })
                .returning()
            await tx.insert(entries).values({ ticketId: ticket.id, authorId: member.userId, kind: 'reply', body })
            const recipientIds = await recordTicketEvent(tx, member, ticket, 'ticket.created')
            return { ticket, recipientIds }
        })
        this.events.refresh(recipientIds)
        return ticket
    }

    async reply(member: Membership, id: string, input: z.infer<typeof reply>) {
        if (input.kind === 'note') staff(member)
        const recipientIds = await db.transaction(async (tx) => {
            const ticket = await getTicket(member, id, tx)
            const firstReply =
                member.role !== 'customer' &&
                ticket.requesterId !== member.userId &&
                input.kind === 'reply' &&
                !ticket.firstReplyAt
            const now = new Date()
            await tx.insert(entries).values({ ticketId: id, authorId: member.userId, ...input })
            await tx
                .update(tickets)
                .set({ updatedAt: now, firstReplyAt: firstReply ? now : undefined })
                .where(eq(tickets.id, id))
            return recordTicketEvent(tx, member, ticket, `ticket.${input.kind}`)
        })
        this.events.refresh(recipientIds)
        return { ok: true }
    }

    async update(member: Membership, id: string, input: z.infer<typeof update>) {
        staff(member)
        const recipientIds = await db.transaction(async (tx) => {
            if (input.assigneeId) {
                const [person] = await tx
                    .select({ id: members.userId })
                    .from(members)
                    .where(and(activeStaff(member.workspaceId), eq(members.userId, input.assigneeId)))
                    .for('share')
                if (!person) throw new BadRequestException('Choose a team member')
            }
            const current = await getTicket(member, id, tx)
            const changes = updateFields.filter(
                (key) => input[key] !== undefined && !isDeepStrictEqual(current[key], input[key])
            )
            if (!changes.length) return []

            const statusChanged = changes.includes('status')
            const updates: Partial<typeof tickets.$inferInsert> = { ...input, updatedAt: new Date() }
            if (statusChanged) updates.resolvedAt = input.status === 'resolved' ? updates.updatedAt : null
            const [ticket] = await tx.update(tickets).set(updates).where(eq(tickets.id, id)).returning()
            const history = changes.map((key) => {
                const value = input[key]
                const label = Array.isArray(value) ? value.join(', ') : (value ?? 'unassigned')
                return `${key} → ${label}`
            })
            await tx
                .insert(entries)
                .values({ ticketId: id, authorId: member.userId, kind: 'change', body: history.join(' · ') })
            return recordTicketEvent(tx, member, ticket, 'ticket.updated', statusChanged)
        })
        this.events.refresh(recipientIds)
        return { ok: true }
    }

    async analytics(member: Membership) {
        staff(member)
        const averageMinutes = (end: SQLWrapper) =>
            sql<number | null>`avg(extract(epoch from (${end} - ${tickets.createdAt})) / 60)::float8`
        const [[summary], trend, workload] = await Promise.all([
            db
                .select({
                    total: count(),
                    open: sql<number>`count(*) filter(where status='open')::int`,
                    pending: sql<number>`count(*) filter(where status='pending')::int`,
                    resolved: sql<number>`count(*) filter(where status='resolved')::int`,
                    responseMinutes: averageMinutes(tickets.firstReplyAt),
                    resolutionMinutes: averageMinutes(tickets.resolvedAt)
                })
                .from(tickets)
                .where(visibleTickets(member)),
            db.execute<{ day: string; opened: number; resolved: number }>(sql`
                select d::date::text as day,
                    (select count(*)::int from ticket
                     where workspace_id = ${member.workspaceId} and created_at >= d and created_at < d + interval '1 day') as opened,
                    (select count(*)::int from ticket
                     where workspace_id = ${member.workspaceId} and resolved_at >= d and resolved_at < d + interval '1 day') as resolved
                from generate_series(current_date - 13, current_date, interval '1 day') d
                order by d
            `),
            db
                .select({ id: user.id, name: user.name, active: count(tickets.id) })
                .from(members)
                .innerJoin(user, eq(user.id, members.userId))
                .leftJoin(
                    tickets,
                    and(
                        eq(tickets.workspaceId, member.workspaceId),
                        eq(tickets.assigneeId, members.userId),
                        ne(tickets.status, 'resolved')
                    )
                )
                .where(activeStaff(member.workspaceId))
                .groupBy(user.id, user.name)
                .orderBy(desc(count(tickets.id)), asc(user.name))
        ])
        return { ...summary, trend: trend.rows, workload }
    }
}
