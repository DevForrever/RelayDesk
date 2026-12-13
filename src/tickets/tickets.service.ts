import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { and, arrayContains, asc, count, desc, eq, ilike, ne, or, sql } from 'drizzle-orm'
import type { z } from 'zod'
import { db, type Transaction } from '../db/database.js'
import { deliveries, entries, hooks, members, notices, tickets, user } from '../db/schema.js'
// biome-ignore lint/style/useImportType: Nest needs the runtime constructor for dependency injection.
import { EventsGateway } from '../events/events.gateway.js'
import { type Membership, staff } from '../identity/access.js'
import type { filters, newTicket, reply, update } from './tickets.schemas.js'

type Ticket = typeof tickets.$inferSelect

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

async function recordTicketEvent(
    tx: Transaction,
    member: Membership,
    ticket: Ticket,
    event: keyof typeof eventLabels,
    internal = event === 'ticket.note'
) {
    const title = `${eventLabels[event]} · ${ticket.subject}`
    const audience = await tx
        .select({ id: members.userId })
        .from(members)
        .where(
            and(
                eq(members.workspaceId, member.workspaceId),
                eq(members.active, true),
                or(ne(members.role, 'customer'), internal ? undefined : eq(members.userId, ticket.requesterId))
            )
        )
    const recipientIds = audience.map(({ id }) => id)
    const notifications = recipientIds
        .filter((userId) => userId !== member.userId)
        .map((userId) => ({ workspaceId: member.workspaceId, userId, ticketId: ticket.id, title }))
    if (notifications.length) await tx.insert(notices).values(notifications)

    const endpoints = await tx.select({ id: hooks.id }).from(hooks).where(eq(hooks.workspaceId, member.workspaceId))
    if (!endpoints.length) return recipientIds

    const body = JSON.stringify({
        event,
        workspaceId: member.workspaceId,
        ticketId: ticket.id,
        number: ticket.number,
        status: ticket.status,
        occurredAt: new Date()
    })
    await tx.insert(deliveries).values(endpoints.map(({ id }) => ({ hookId: id, body })))
    return recipientIds
}

@Injectable()
export class TicketsService {
    constructor(private readonly events: EventsGateway) {}

    async list(member: Membership, filter: z.infer<typeof filters>) {
        const where = and(
            visibleTickets(member),
            filter.q
                ? or(
                      ilike(tickets.subject, `%${filter.q}%`),
                      sql`${tickets.number}::text = ${filter.q.replace(/^#/, '')}`
                  )
                : undefined,
            filter.status ? eq(tickets.status, filter.status) : undefined,
            filter.priority ? eq(tickets.priority, filter.priority) : undefined,
            filter.category ? eq(tickets.category, filter.category) : undefined,
            filter.tag ? arrayContains(tickets.tags, [filter.tag]) : undefined,
            filter.assignee ? eq(tickets.assigneeId, filter.assignee) : undefined
        )
        const order = {
            oldest: asc(tickets.createdAt),
            priority: desc(tickets.priority),
            recent: desc(tickets.updatedAt)
        }[filter.sort]
        const [items, [total]] = await Promise.all([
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
                .limit(30)
                .offset((filter.page - 1) * 30),
            db.select({ value: count() }).from(tickets).where(where)
        ])
        return { items, total: total.value }
    }

    async detail(member: Membership, id: string) {
        const [ticket] = await db
            .select()
            .from(tickets)
            .where(and(visibleTickets(member), eq(tickets.id, id)))
        if (!ticket) throw new NotFoundException()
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
        const { ticket, recipientIds } = await db.transaction(async (tx) => {
            const [ticket] = await tx
                .insert(tickets)
                .values({
                    workspaceId: member.workspaceId,
                    requesterId: member.userId,
                    subject: input.subject,
                    category: input.category
                })
                .returning()
            await tx
                .insert(entries)
                .values({ ticketId: ticket.id, authorId: member.userId, kind: 'reply', body: input.body })
            const recipientIds = await recordTicketEvent(tx, member, ticket, 'ticket.created')
            return { ticket, recipientIds }
        })
        this.events.refresh(recipientIds)
        return ticket
    }

    async reply(member: Membership, id: string, input: z.infer<typeof reply>) {
        if (input.kind === 'note') staff(member)
        const recipientIds = await db.transaction(async (tx) => {
            const [ticket] = await tx
                .select()
                .from(tickets)
                .where(and(visibleTickets(member), eq(tickets.id, id)))
                .for('update')
            if (!ticket) throw new NotFoundException()
            const firstReply =
                member.role !== 'customer' &&
                ticket.requesterId !== member.userId &&
                input.kind === 'reply' &&
                !ticket.firstReplyAt
            await tx.insert(entries).values({ ticketId: id, authorId: member.userId, ...input })
            await tx
                .update(tickets)
                .set({ updatedAt: new Date(), ...(firstReply && { firstReplyAt: new Date() }) })
                .where(eq(tickets.id, id))
            return recordTicketEvent(tx, member, ticket, input.kind === 'note' ? 'ticket.note' : 'ticket.reply')
        })
        this.events.refresh(recipientIds)
        return { ok: true }
    }

    async update(member: Membership, id: string, input: z.infer<typeof update>) {
        staff(member)
        const recipientIds = await db.transaction(async (tx) => {
            if (input.assigneeId) {
                const [person] = await tx
                    .select()
                    .from(members)
                    .where(
                        and(
                            eq(members.workspaceId, member.workspaceId),
                            eq(members.active, true),
                            eq(members.userId, input.assigneeId),
                            ne(members.role, 'customer')
                        )
                    )
                    .for('share')
                if (!person) throw new BadRequestException('Choose a team member')
            }
            const [current] = await tx
                .select()
                .from(tickets)
                .where(and(visibleTickets(member), eq(tickets.id, id)))
                .for('update')
            if (!current) throw new NotFoundException()
            const changes = Object.entries(input).filter(
                ([key, value]) => JSON.stringify(current[key as keyof Ticket]) !== JSON.stringify(value)
            )
            if (!changes.length) return []
            const statusChanged = input.status !== undefined && input.status !== current.status
            const updates: Partial<typeof tickets.$inferInsert> = { ...input, updatedAt: new Date() }
            if (statusChanged) updates.resolvedAt = input.status === 'resolved' ? new Date() : null
            const [ticket] = await tx.update(tickets).set(updates).where(eq(tickets.id, id)).returning()
            await tx.insert(entries).values({
                ticketId: id,
                authorId: member.userId,
                kind: 'change',
                body: changes
                    .map(
                        ([key, value]) =>
                            `${key} → ${Array.isArray(value) ? value.join(', ') : (value ?? 'unassigned')}`
                    )
                    .join(' · ')
            })
            return recordTicketEvent(tx, member, ticket, 'ticket.updated', !statusChanged)
        })
        this.events.refresh(recipientIds)
        return { ok: true }
    }

    async analytics(member: Membership) {
        staff(member)
        const [[summary], trend, workload] = await Promise.all([
            db
                .select({
                    total: count(),
                    open: sql<number>`count(*) filter(where status='open')::int`,
                    pending: sql<number>`count(*) filter(where status='pending')::int`,
                    resolved: sql<number>`count(*) filter(where status='resolved')::int`,
                    responseMinutes: sql<
                        number | null
                    >`avg(extract(epoch from (first_reply_at - created_at)) / 60)::float8`,
                    resolutionMinutes: sql<
                        number | null
                    >`avg(extract(epoch from (resolved_at - created_at)) / 60)::float8`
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
                .where(
                    and(
                        eq(members.workspaceId, member.workspaceId),
                        eq(members.active, true),
                        ne(members.role, 'customer')
                    )
                )
                .groupBy(user.id, user.name)
                .orderBy(desc(count(tickets.id)), asc(user.name))
        ])
        return { ...summary, trend: trend.rows, workload }
    }
}
