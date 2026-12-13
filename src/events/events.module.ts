import { Body, Controller, Delete, Get, Module, Param, Patch, Post, UseGuards } from '@nestjs/common'
import { z } from 'zod'
import type { Membership } from '../identity/access.js'
import { Member, SessionGuard, WorkspaceGuard } from '../identity/access.js'
import { EventsGateway } from './events.gateway.js'
import { NotificationsService } from './notifications.service.js'
import { WebhooksService } from './webhooks.js'

const endpoint = z.strictObject({ url: z.url().max(2048) })
@Controller('api/workspaces/:wid')
@UseGuards(SessionGuard, WorkspaceGuard)
class EventsController {
    constructor(
        private readonly hooks: WebhooksService,
        private readonly notifications: NotificationsService
    ) {}
    @Get('webhooks') list(@Member() member: Membership) {
        return this.hooks.list(member)
    }

    @Post('webhooks') create(@Member() member: Membership, @Body({ schema: endpoint }) body: z.infer<typeof endpoint>) {
        return this.hooks.create(member, body.url)
    }

    @Delete('webhooks/:id') remove(@Member() member: Membership, @Param('id', { schema: z.uuid() }) id: string) {
        return this.hooks.remove(member, id)
    }

    @Get('notifications') listNotifications(@Member() member: Membership) {
        return this.notifications.list(member)
    }

    @Patch('notifications/read') markRead(@Member() member: Membership) {
        return this.notifications.markRead(member)
    }
}

@Module({
    controllers: [EventsController],
    providers: [EventsGateway, WebhooksService, NotificationsService],
    exports: [EventsGateway]
})
export class EventsModule {}
