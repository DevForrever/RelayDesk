import {
    type CanActivate,
    createParamDecorator,
    type ExecutionContext,
    ForbiddenException,
    Injectable,
    NotFoundException,
    UnauthorizedException
} from '@nestjs/common'
import { fromNodeHeaders } from 'better-auth/node'
import { and, eq } from 'drizzle-orm'
import type { Request } from 'express'
import { z } from 'zod'
import { db } from '../db/database.js'
import { members } from '../db/schema.js'
import { auth } from './auth.js'

export type Actor = { id: string; email: string }
export type Membership = typeof members.$inferSelect
type ContextRequest = Request & { actor: Actor; membership: Membership }

export function activeMembers(workspaceId: string) {
    return and(eq(members.workspaceId, workspaceId), eq(members.active, true))
}

@Injectable()
export class SessionGuard implements CanActivate {
    async canActivate(context: ExecutionContext) {
        const req = context.switchToHttp().getRequest<ContextRequest>()
        const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) })
        if (!session) throw new UnauthorizedException()
        req.actor = { id: session.user.id, email: session.user.email }
        return true
    }
}

@Injectable()
export class WorkspaceGuard implements CanActivate {
    async canActivate(context: ExecutionContext) {
        const req = context.switchToHttp().getRequest<ContextRequest>()
        const id = z.uuid().safeParse(req.params.wid)
        if (!id.success) throw new NotFoundException()
        const [member] = await db
            .select()
            .from(members)
            .where(and(activeMembers(id.data), eq(members.userId, req.actor.id)))
        if (!member) throw new NotFoundException()
        req.membership = member
        return true
    }
}

export const CurrentUser = createParamDecorator(
    (_, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<ContextRequest>().actor
)
export const Member = createParamDecorator(
    (_, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<ContextRequest>().membership
)

export function staff(member: Membership) {
    if (member.role === 'customer') throw new ForbiddenException()
}

export function manager(member: Membership) {
    if (member.role !== 'owner' && member.role !== 'admin') throw new ForbiddenException()
}

export function owner(member: Membership) {
    if (member.role !== 'owner') throw new ForbiddenException()
}
