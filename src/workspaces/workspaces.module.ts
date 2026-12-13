import { Body, Controller, Delete, Get, Module, Param, Patch, Post, UseGuards } from '@nestjs/common'
import { z } from 'zod'
import { EventsModule } from '../events/events.module.js'
import type { Actor, Membership } from '../identity/access.js'
import { CurrentUser, Member, SessionGuard, WorkspaceGuard } from '../identity/access.js'
import { WorkspacesService } from './workspaces.service.js'

const space = z.strictObject({ name: z.string().trim().min(1).max(80) })
const settings = space
    .partial()
    .extend({ portalOpen: z.boolean().optional() })
    .refine((value) => Object.keys(value).length > 0)
const role = z.enum(['agent', 'admin', 'customer'])
const invitation = z.strictObject({ email: z.email().toLowerCase().max(254), role })
const change = z.strictObject({ role })
const token = z.strictObject({ token: z.string().regex(/^[0-9a-f]{64}$/) })
@Controller('api/workspaces')
@UseGuards(SessionGuard)
class WorkspacesController {
    constructor(private readonly spaces: WorkspacesService) {}

    @Get() list(@CurrentUser() actor: Actor) {
        return this.spaces.list(actor.id)
    }

    @Post() create(@CurrentUser() actor: Actor, @Body({ schema: space }) body: z.infer<typeof space>) {
        return this.spaces.create(actor.id, body.name)
    }

    @Post(':wid/join') join(@CurrentUser() actor: Actor, @Param('wid', { schema: z.uuid() }) wid: string) {
        return this.spaces.join(actor.id, wid)
    }

    @Post('accept') accept(@CurrentUser() actor: Actor, @Body({ schema: token }) body: z.infer<typeof token>) {
        return this.spaces.accept(actor, body.token)
    }
}

@Controller('api/workspaces/:wid')
@UseGuards(SessionGuard, WorkspaceGuard)
class TeamController {
    constructor(private readonly spaces: WorkspacesService) {}

    @Patch() settings(@Member() member: Membership, @Body({ schema: settings }) body: z.infer<typeof settings>) {
        return this.spaces.settings(member, body)
    }

    @Delete('members/:id') remove(@Member() member: Membership, @Param('id') id: string) {
        return this.spaces.remove(member, id)
    }

    @Get('members') members(@Member() member: Membership) {
        return this.spaces.people(member)
    }

    @Patch('members/:id') change(
        @Member() member: Membership,
        @Param('id') id: string,
        @Body({ schema: change }) body: z.infer<typeof change>
    ) {
        return this.spaces.changeRole(member, id, body.role)
    }

    @Post('invitations') invite(
        @Member() member: Membership,
        @Body({ schema: invitation }) body: z.infer<typeof invitation>
    ) {
        return this.spaces.invite(member, body.email, body.role)
    }

    @Get('invitations') invites(@Member() member: Membership) {
        return this.spaces.invitations(member)
    }

    @Delete('invitations/:id') revoke(@Member() member: Membership, @Param('id', { schema: z.uuid() }) id: string) {
        return this.spaces.revoke(member, id)
    }
}

@Module({
    imports: [EventsModule],
    controllers: [WorkspacesController, TeamController],
    providers: [WorkspacesService]
})
export class WorkspacesModule {}
