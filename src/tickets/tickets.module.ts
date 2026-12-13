import { Body, Controller, Get, Module, Param, Patch, Post, Query, UseGuards } from '@nestjs/common'
import { z } from 'zod'
import { EventsModule } from '../events/events.module.js'
import type { Membership } from '../identity/access.js'
import { Member, SessionGuard, WorkspaceGuard } from '../identity/access.js'
import { filters, newTicket, reply, update } from './tickets.schemas.js'
import { TicketsService } from './tickets.service.js'

@Controller('api/workspaces/:wid')
@UseGuards(SessionGuard, WorkspaceGuard)
class TicketsController {
    constructor(private readonly tickets: TicketsService) {}

    @Get('tickets') list(@Member() member: Membership, @Query({ schema: filters }) query: z.infer<typeof filters>) {
        return this.tickets.list(member, query)
    }

    @Get('analytics') analytics(@Member() member: Membership) {
        return this.tickets.analytics(member)
    }

    @Post('tickets') create(
        @Member() member: Membership,
        @Body({ schema: newTicket }) body: z.infer<typeof newTicket>
    ) {
        return this.tickets.create(member, body)
    }

    @Get('tickets/:id') detail(@Member() member: Membership, @Param('id', { schema: z.uuid() }) id: string) {
        return this.tickets.detail(member, id)
    }

    @Patch('tickets/:id') update(
        @Member() member: Membership,
        @Param('id', { schema: z.uuid() }) id: string,
        @Body({ schema: update }) body: z.infer<typeof update>
    ) {
        return this.tickets.update(member, id, body)
    }

    @Post('tickets/:id/messages') reply(
        @Member() member: Membership,
        @Param('id', { schema: z.uuid() }) id: string,
        @Body({ schema: reply }) body: z.infer<typeof reply>
    ) {
        return this.tickets.reply(member, id, body)
    }
}

@Module({ controllers: [TicketsController], imports: [EventsModule], providers: [TicketsService] })
export class TicketsModule {}
