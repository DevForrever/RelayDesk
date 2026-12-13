import { createHash, randomBytes } from 'node:crypto'
import {
    BadRequestException,
    ConflictException,
    ForbiddenException,
    Injectable,
    NotFoundException,
    ServiceUnavailableException
} from '@nestjs/common'
import { and, asc, eq, gt, ne, or } from 'drizzle-orm'
import { db, type Transaction } from '../db/database.js'
import { invites, members, notices, tickets, user, workspaces } from '../db/schema.js'
// biome-ignore lint/style/useImportType: Nest needs the runtime constructor for dependency injection.
import { EventsGateway } from '../events/events.gateway.js'
import { type Actor, type Membership, manager, owner, staff } from '../identity/access.js'
import { config, sendMail } from '../identity/auth.js'

const digest = (token: string) => createHash('sha256').update(token).digest('hex')
type InviteRole = Exclude<Membership['role'], 'owner'>

function activeNonOwner(workspaceId: string, userId: string) {
    return and(
        eq(members.workspaceId, workspaceId),
        eq(members.userId, userId),
        eq(members.active, true),
        ne(members.role, 'owner')
    )
}

async function clearStaffAccess(tx: Transaction, workspaceId: string, userId: string) {
    await tx
        .update(tickets)
        .set({ assigneeId: null })
        .where(and(eq(tickets.workspaceId, workspaceId), eq(tickets.assigneeId, userId)))
    await tx.delete(notices).where(and(eq(notices.workspaceId, workspaceId), eq(notices.userId, userId)))
}

@Injectable()
export class WorkspacesService {
    constructor(private readonly events: EventsGateway) {}

    list(userId: string) {
        return db
            .select({ id: workspaces.id, name: workspaces.name, portalOpen: workspaces.portalOpen, role: members.role })
            .from(members)
            .innerJoin(workspaces, eq(members.workspaceId, workspaces.id))
            .where(and(eq(members.userId, userId), eq(members.active, true)))
            .orderBy(asc(workspaces.name))
    }

    create(userId: string, name: string) {
        return db.transaction(async (tx) => {
            const [workspace] = await tx.insert(workspaces).values({ name }).returning()
            await tx.insert(members).values({ workspaceId: workspace.id, userId, role: 'owner' })
            return workspace
        })
    }

    join(userId: string, workspaceId: string) {
        return db.transaction(async (tx) => {
            const [space] = await tx
                .select({ id: workspaces.id })
                .from(workspaces)
                .where(and(eq(workspaces.id, workspaceId), eq(workspaces.portalOpen, true)))
                .for('share')
            if (!space) throw new NotFoundException('Portal unavailable')
            await tx.insert(members).values({ workspaceId, userId, role: 'customer' }).onConflictDoNothing()
            const [membership] = await tx
                .select({ active: members.active })
                .from(members)
                .where(and(eq(members.userId, userId), eq(members.workspaceId, workspaceId)))
            if (!membership?.active) throw new ForbiddenException('Access to this workspace was revoked')
            return space
        })
    }

    async settings(member: Membership, settings: { name?: string; portalOpen?: boolean }) {
        manager(member)
        const [workspace] = await db
            .update(workspaces)
            .set(settings)
            .where(eq(workspaces.id, member.workspaceId))
            .returning()
        return workspace
    }

    people(member: Membership) {
        staff(member)
        return db
            .select({ id: user.id, name: user.name, email: user.email, role: members.role })
            .from(members)
            .innerJoin(user, eq(user.id, members.userId))
            .where(and(eq(members.workspaceId, member.workspaceId), eq(members.active, true)))
            .orderBy(asc(user.name))
    }

    async invite(member: Membership, email: string, role: InviteRole) {
        manager(member)
        if (role === 'admin') owner(member)
        const token = randomBytes(32).toString('hex')
        const [created] = await db
            .insert(invites)
            .values({
                workspaceId: member.workspaceId,
                email,
                role,
                digest: digest(token),
                expiresAt: new Date(Date.now() + 7 * 86400000)
            })
            .returning({ id: invites.id })
        const link = new URL('/join', config.WEB_ORIGIN)
        link.hash = new URLSearchParams({ invite: token }).toString()
        try {
            await sendMail(email, 'Your RelayDesk invitation', link.href)
        } catch {
            await db.delete(invites).where(eq(invites.id, created.id))
            throw new ServiceUnavailableException('Could not send the invitation. Please try again later.')
        }
        return { url: link.href }
    }

    invitations(member: Membership) {
        manager(member)
        return db
            .select({ id: invites.id, email: invites.email, role: invites.role, expiresAt: invites.expiresAt })
            .from(invites)
            .where(and(eq(invites.workspaceId, member.workspaceId), gt(invites.expiresAt, new Date())))
    }

    async revoke(member: Membership, id: string) {
        manager(member)
        await db
            .delete(invites)
            .where(
                and(
                    eq(invites.workspaceId, member.workspaceId),
                    eq(invites.id, id),
                    member.role === 'admin' ? ne(invites.role, 'admin') : undefined
                )
            )
        return { ok: true }
    }

    accept(actor: Actor, token: string) {
        return db.transaction(async (tx) => {
            const [invite] = await tx
                .delete(invites)
                .where(
                    and(
                        eq(invites.digest, digest(token)),
                        eq(invites.email, actor.email.toLowerCase()),
                        gt(invites.expiresAt, new Date())
                    )
                )
                .returning()
            if (!invite) throw new NotFoundException('Invitation unavailable for this account')
            const [membership] = await tx
                .insert(members)
                .values({ workspaceId: invite.workspaceId, userId: actor.id, role: invite.role })
                .onConflictDoUpdate({
                    target: [members.workspaceId, members.userId],
                    set: { role: invite.role, active: true },
                    setWhere: or(eq(members.role, 'customer'), eq(members.active, false))
                })
                .returning({ userId: members.userId })
            if (!membership) throw new ConflictException('Already a team member')
            return { id: invite.workspaceId }
        })
    }

    async changeRole(member: Membership, id: string, role: InviteRole) {
        owner(member)
        if (id === member.userId) throw new BadRequestException('Owner role is fixed')
        await db.transaction(async (tx) => {
            const [updated] = await tx
                .update(members)
                .set({ role })
                .where(activeNonOwner(member.workspaceId, id))
                .returning({ userId: members.userId })
            if (!updated) throw new ForbiddenException()
            if (role === 'customer') await clearStaffAccess(tx, member.workspaceId, id)
        })
        this.events.refresh([id, member.userId], 'membership')
        return { ok: true }
    }

    async remove(member: Membership, id: string) {
        owner(member)
        if (id === member.userId) throw new BadRequestException('Owner access is fixed')
        await db.transaction(async (tx) => {
            const [person] = await tx
                .update(members)
                .set({ active: false })
                .where(activeNonOwner(member.workspaceId, id))
                .returning({ userId: members.userId })
            if (!person) throw new NotFoundException()
            await clearStaffAccess(tx, member.workspaceId, id)
            const [identity] = await tx.select({ email: user.email }).from(user).where(eq(user.id, id))
            await tx
                .delete(invites)
                .where(and(eq(invites.workspaceId, member.workspaceId), eq(invites.email, identity.email)))
        })
        this.events.refresh([member.userId, id], 'membership')
        return { ok: true }
    }
}
