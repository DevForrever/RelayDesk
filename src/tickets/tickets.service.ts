import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { and, arrayContains, asc, count, desc, eq, ilike, ne, or, sql } from 'drizzle-orm'
import type { z } from 'zod'
import { db } from '../db/database.js'
import type { Transaction } from '../db/database.js'
import { deliveries, entries, hooks, members, notices, tickets, user } from '../db/schema.js'
import { EventsGateway } from '../events/events.gateway.js'
import type { Membership } from '../identity/access.js'
import { staff } from '../identity/access.js'
import type { filters, newTicket, reply, update } from './tickets.schemas.js'
type Ticket = typeof tickets.$inferSelect
const visibleTickets = (member: Membership) =>
    and(
        eq(tickets.workspaceId, member.workspaceId),
        member.role === 'customer' ? eq(tickets.requesterId, member.userId) : undefined
    )
async function recordTicketEvent(
    tx: Transaction,
    member: Membership,
    ticket: Ticket,
    event: string,
    title: string,
    internal = false
) {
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
    const recipients = audience.filter((a) => a.id !== member.userId)
    if (recipients.length)
        await tx
            .insert(notices)
            .values(
                recipients.map((a) => ({ workspaceId: member.workspaceId, userId: a.id, ticketId: ticket.id, title }))
            )
    const endpoints = await tx.select({ id: hooks.id }).from(hooks).where(eq(hooks.workspaceId, member.workspaceId))
    const body = JSON.stringify({
        event,
        workspaceId: member.workspaceId,
        ticketId: ticket.id,
        number: ticket.number,
        status: ticket.status,
        occurredAt: new Date()
    })
    if (endpoints.length) await tx.insert(deliveries).values(endpoints.map((h) => ({ hookId: h.id, body })))
    return audience.map((a) => a.id)
}
@Injectable()
export class TicketsService {
    constructor(private readonly events: EventsGateway) {}
    async list(member: Membership, filter: z.infer<typeof filters>) {
        const where = and(
            visibleTickets(member),
            filter.q
                ? or(
                      ilike(tickets.subject, '%' + filter.q + '%'),
                      sql`${tickets.number}::text = ${filter.q.replace(/^#/, '')}`
                  )
                : undefined,
            filter.status ? eq(tickets.status, filter.status) : undefined,
            filter.priority ? eq(tickets.priority, filter.priority) : undefined,
            filter.category ? eq(tickets.category, filter.category) : undefined,
            filter.tag ? arrayContains(tickets.tags, [filter.tag]) : undefined,
            filter.assignee ? eq(tickets.assigneeId, filter.assignee) : undefined
        )
        const order =
            filter.sort === 'oldest'
                ? asc(tickets.createdAt)
                : filter.sort === 'priority'
                  ? desc(tickets.priority)
                  : desc(tickets.updatedAt)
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
            return {
                ticket,
                recipientIds: await recordTicketEvent(
                    tx,
                    member,
                    ticket,
                    'ticket.created',
                    'New ticket · ' + ticket.subject
                )
            }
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
            return recordTicketEvent(
                tx,
                member,
                ticket,
                input.kind === 'note' ? 'ticket.note' : 'ticket.reply',
                (input.kind === 'note' ? 'Internal note' : 'New reply') + ' · ' + ticket.subject,
                input.kind === 'note'
            )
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
            const [old] = await tx
                .select()
                .from(tickets)
                .where(and(visibleTickets(member), eq(tickets.id, id)))
                .for('update')
            if (!old) throw new NotFoundException()
            const changes = Object.entries(input).filter(
                ([key, value]) => JSON.stringify(old[key as keyof Ticket]) !== JSON.stringify(value)
            )
            if (!changes.length) return []
            const [ticket] = await tx
                .update(tickets)
                .set({
                    ...input,
                    updatedAt: new Date(),
                    ...(input.status &&
                        input.status !== old.status && { resolvedAt: input.status === 'resolved' ? new Date() : null })
                })
                .where(eq(tickets.id, id))
                .returning()
            await tx.insert(entries).values({
                ticketId: id,
                authorId: member.userId,
                kind: 'change',
                body: changes
                    .map(([k, v]) => k + ' → ' + (Array.isArray(v) ? v.join(', ') : (v ?? 'unassigned')))
                    .join(' · ')
            })
            return recordTicketEvent(
                tx,
                member,
                ticket,
                'ticket.updated',
                'Ticket updated · ' + ticket.subject,
                ticket.status === old.status
            )
        })
        this.events.refresh(recipientIds)
        return { ok: true }
    }
    async analytics(member: Membership) {
        staff(member)
        const [summary, trend, workload] = await Promise.all([
            db
                .select({
                    total: count(),
                    open: sql<number>`count(*) filter(where status='open')::int`,
                    pending: sql<number>`count(*) filter(where status='pending')::int`,
                    resolved: sql<number>`count(*) filter(where status='resolved')::int`,
                    responseMinutes: sql<
                        number | null
                    >`avg(extract(epoch from (first_reply_at-created_at))/60)::float8`,
                    resolutionMinutes: sql<number | null>`avg(extract(epoch from (resolved_at-created_at))/60)::float8`
                })
                .from(tickets)
                .where(visibleTickets(member)),
            db.execute<{ day: string; opened: number; resolved: number }>(sql`select d::date::text as day,
                (select count(*)::int from ticket where workspace_id=${member.workspaceId} and created_at>=d and created_at<d+interval '1 day') as opened,
                (select count(*)::int from ticket where workspace_id=${member.workspaceId} and resolved_at>=d and resolved_at<d+interval '1 day') as resolved
                from generate_series(date_trunc('day',now())-interval '13 days',date_trunc('day',now()),interval '1 day') d order by d`),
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
        return { ...summary[0], trend: trend.rows, workload }
    }
}
