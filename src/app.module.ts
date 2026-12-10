import { pool } from './db/database.js'
import { Module, type OnApplicationShutdown } from '@nestjs/common'
import { HealthController } from './health.controller.js'
import { WorkspacesModule } from './workspaces/workspaces.module.js'
import { TicketsModule } from './tickets/tickets.module.js'
@Module({ imports: [WorkspacesModule, TicketsModule], controllers: [HealthController] })
export class AppModule implements OnApplicationShutdown {
    async onApplicationShutdown() {
        await pool.end()
    }
}
