import { Controller, Get, Module, type OnApplicationShutdown } from '@nestjs/common'
import { pool } from './db/database.js'
import { TicketsModule } from './tickets/tickets.module.js'
import { WorkspacesModule } from './workspaces/workspaces.module.js'

@Controller('health')
class HealthController {
    @Get() async ready() {
        await pool.query('select 1')
        return { status: 'ready' }
    }
}

@Module({ imports: [WorkspacesModule, TicketsModule], controllers: [HealthController] })
export class AppModule implements OnApplicationShutdown {
    onApplicationShutdown() {
        return pool.end()
    }
}
